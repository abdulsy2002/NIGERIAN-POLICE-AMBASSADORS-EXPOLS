import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentScope, AppointmentStatus, MemberStatus, Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { isStateBaseCode } from '../common/state-bases';

const officeCategories = ['EXECUTIVE', 'BOARD_OF_TRUSTEES', 'COUNCIL', 'PATRON', 'OTHER'];
const permissionNamePattern = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;
const chapterPermissions = new Set([
  'members.read',
  'members.approve',
  'members.status.manage',
  'profile-requests.manage',
  'broadcasts.manage',
  'support.manage',
  'payments.read',
]);

@Injectable()
export class BoardManagementService {
  private readonly logger = new Logger(BoardManagementService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getCatalog(actor: AuthenticatedRequest['user']) {
    const chapterCode = actor.role === 'STATE_ADMIN' ? this.getChapterCode(actor) : undefined;
    const [offices, roles, permissions, appointments] = await Promise.all([
      this.prisma.office.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
      this.prisma.role.findMany({
        include: { permissions: { include: { permission: true }, orderBy: { permissionId: 'asc' } } },
        orderBy: { name: 'asc' },
      }),
      this.prisma.permission.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.appointment.findMany({
        ...(chapterCode ? {
          where: { scopeType: AppointmentScope.CHAPTER, stateBaseCode: chapterCode },
        } : {}),
        include: {
          user: { select: { id: true, fullName: true, email: true, role: true, memberStatus: true } },
          office: { select: { id: true, name: true, code: true } },
          role: { select: { id: true, name: true, code: true } },
          createdBy: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 200,
      }),
    ]);

    const catalogRoles = roles.map(({ permissions: rolePermissions, ...role }) => ({
      ...role,
      permissions: rolePermissions.map(({ permission }) => permission),
    }));

    return {
      offices,
      roles: chapterCode
        ? catalogRoles.filter((role) => role.permissions.every(({ name }) => chapterPermissions.has(name)))
        : catalogRoles,
      permissions: chapterCode
        ? permissions.filter(({ name }) => chapterPermissions.has(name))
        : permissions,
      appointments,
    };
  }

  async searchEligibleUsers(rawQuery: string, actor: AuthenticatedRequest['user']) {
    const query = rawQuery?.trim();
    if (!query || query.length < 2) {
      throw new BadRequestException('Enter at least 2 characters to search members');
    }
    if (query.length > 100) {
      throw new BadRequestException('Search must be 100 characters or fewer');
    }
    return this.prisma.user.findMany({
      where: {
        role: { in: [UserRole.ALUMNI, UserRole.AMBASSADOR] },
        memberStatus: MemberStatus.ACTIVE,
        isApproved: true,
        ...(actor.role === 'STATE_ADMIN' ? { stateBaseCode: this.getChapterCode(actor) } : {}),
        OR: [
          { fullName: { contains: query, mode: 'insensitive' } },
          { email: { contains: query, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        stateBaseCode: true,
        stateBaseName: true,
      },
      orderBy: { fullName: 'asc' },
      take: 20,
    });
  }

  async createOffice(input: { name: string; code: string; category: string; description?: string }, actor: AuthenticatedRequest['user']) {
    this.assertSuperAdmin(actor);
    if (!input || typeof input !== 'object') throw new BadRequestException('Office details are required');
    const data = this.validateOffice(input);
    try {
      const office = await this.prisma.office.create({ data });
      await this.audit(actor, 'CREATE_BOARD_OFFICE', { officeId: office.id, code: office.code });
      return { success: true, data: office };
    } catch (error) {
      this.rethrowUniqueConflict(error, 'An office with this name or code already exists');
      throw error;
    }
  }

  async updateOffice(
    id: string,
    input: Partial<{ name: string; code: string; category: string; description: string | null }>,
    actor: AuthenticatedRequest['user'],
  ) {
    this.assertSuperAdmin(actor);
    if (!input || typeof input !== 'object') throw new BadRequestException('Office details are required');
    const existing = await this.prisma.office.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Office not found');
    const data = this.validateOffice({ ...existing, ...input });
    try {
      const office = await this.prisma.office.update({ where: { id }, data });
      await this.audit(actor, 'UPDATE_BOARD_OFFICE', { officeId: id, code: office.code });
      return { success: true, data: office };
    } catch (error) {
      this.rethrowUniqueConflict(error, 'An office with this name or code already exists');
      throw error;
    }
  }

  async deleteOffice(id: string, actor: AuthenticatedRequest['user']) {
    this.assertSuperAdmin(actor);
    const existing = await this.prisma.office.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Office not found');
    const appointments = await this.prisma.appointment.count({ where: { officeId: id } });
    if (appointments) throw new ConflictException('This office has appointment history and cannot be deleted');
    await this.prisma.office.delete({ where: { id } });
    await this.audit(actor, 'DELETE_BOARD_OFFICE', { officeId: id, code: existing.code });
    return { success: true };
  }

  async createRole(input: { name: string; code: string; description?: string; permissionNames: string[] }, actor: AuthenticatedRequest['user']) {
    this.assertSuperAdmin(actor);
    if (!input || typeof input !== 'object') throw new BadRequestException('Access role details are required');
    const data = await this.validateRole(input);
    try {
      const role = await this.prisma.role.create({
        data: {
          name: data.name,
          code: data.code,
          description: data.description,
          permissions: { create: data.permissions.map(({ id }) => ({ permissionId: id })) },
        },
        include: { permissions: { include: { permission: true } } },
      });
      await this.audit(actor, 'CREATE_BOARD_ACCESS_ROLE', { roleId: role.id, code: role.code, permissionNames: input.permissionNames });
      return {
        success: true,
        data: { ...role, permissions: role.permissions.map(({ permission }) => permission) },
      };
    } catch (error) {
      this.rethrowUniqueConflict(error, 'A role with this name or code already exists');
      throw error;
    }
  }

  async updateRole(
    id: string,
    input: Partial<{ name: string; code: string; description: string | null; permissionNames: string[] }>,
    actor: AuthenticatedRequest['user'],
  ) {
    this.assertSuperAdmin(actor);
    if (!input || typeof input !== 'object') throw new BadRequestException('Access role details are required');
    const existing = await this.prisma.role.findUnique({
      where: { id },
      include: { permissions: { select: { permission: { select: { name: true } } } } },
    });
    if (!existing) throw new NotFoundException('Access role not found');
    if (existing.isSystem) throw new BadRequestException('The no-access system role cannot be edited');
    const data = await this.validateRole({
      name: input.name ?? existing.name,
      code: input.code ?? existing.code,
      description: input.description === undefined ? existing.description : input.description,
      permissionNames: input.permissionNames ?? existing.permissions.map(({ permission }) => permission.name),
    });
    try {
      const role = await this.prisma.role.update({
        where: { id },
        data: {
          name: data.name,
          code: data.code,
          description: data.description,
          permissions: {
            deleteMany: {},
            create: data.permissions.map(({ id: permissionId }) => ({ permissionId })),
          },
        },
        include: { permissions: { include: { permission: true } } },
      });
      await this.audit(actor, 'UPDATE_BOARD_ACCESS_ROLE', { roleId: id, code: role.code, permissionNames: input.permissionNames });
      return {
        success: true,
        data: { ...role, permissions: role.permissions.map(({ permission }) => permission) },
      };
    } catch (error) {
      this.rethrowUniqueConflict(error, 'A role with this name or code already exists');
      throw error;
    }
  }

  async deleteRole(id: string, actor: AuthenticatedRequest['user']) {
    this.assertSuperAdmin(actor);
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw new NotFoundException('Access role not found');
    if (role.isSystem) throw new BadRequestException('The no-access system role cannot be deleted');
    const appointments = await this.prisma.appointment.count({ where: { roleId: id } });
    if (appointments) throw new ConflictException('This role has appointment history and cannot be deleted');
    await this.prisma.role.delete({ where: { id } });
    await this.audit(actor, 'DELETE_BOARD_ACCESS_ROLE', { roleId: id, code: role.code });
    return { success: true };
  }

  async createAppointment(
    input: {
      userId: string;
      officeId: string;
      roleId: string;
      startDate: string;
      endDate?: string;
      scopeType: string;
      stateBaseCode?: string;
    },
    actor: AuthenticatedRequest['user'],
  ) {
    if (!input || typeof input !== 'object') throw new BadRequestException('Appointment details are required');
    const userId = this.requiredString(input.userId, 'Member');
    const officeId = this.requiredString(input.officeId, 'Office');
    const roleId = this.requiredString(input.roleId, 'Access role');
    const scope = this.validateScope(input.scopeType, input.stateBaseCode);
    this.assertAppointmentScope(actor, scope);
    const startDate = this.parseDate(input.startDate, 'Start date');
    const endDate = input.endDate ? this.parseDate(input.endDate, 'End date') : null;
    if (endDate && endDate <= startDate) throw new BadRequestException('End date must be after start date');

    const [user, office, role] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, memberStatus: true, isApproved: true, stateBaseCode: true },
      }),
      this.prisma.office.findUnique({ where: { id: officeId }, select: { id: true } }),
      this.prisma.role.findUnique({
        where: { id: roleId },
        select: {
          id: true,
          permissions: { select: { permission: { select: { name: true } } } },
        },
      }),
    ]);
    if (
      !user ||
      (user.role !== UserRole.ALUMNI && user.role !== UserRole.AMBASSADOR) ||
      !user.isApproved ||
      user.memberStatus !== MemberStatus.ACTIVE
    ) {
      throw new BadRequestException('Select an active, approved alumni or ambassador account');
    }
    if (actor.role === 'STATE_ADMIN' && user.stateBaseCode !== this.getChapterCode(actor)) {
      throw new ForbiddenException('You can appoint members from your assigned chapter only');
    }
    if (!office) throw new NotFoundException('Office not found');
    if (!role) throw new NotFoundException('Access role not found');
    if (
      actor.role === 'STATE_ADMIN' &&
      role.permissions.some(({ permission }) => !chapterPermissions.has(permission.name))
    ) {
      throw new ForbiddenException('This access role contains permissions unavailable to chapter administrators');
    }

    const overlapping = await this.prisma.appointment.findFirst({
      where: {
        userId,
        officeId,
        status: AppointmentStatus.ACTIVE,
        startDate: { lt: endDate ?? new Date('9999-12-31T23:59:59.999Z') },
        OR: [{ endDate: null }, { endDate: { gt: startDate } }],
      },
      select: { id: true },
    });
    if (overlapping) throw new ConflictException('This member already has an overlapping active appointment in this office');

    const appointment = await this.prisma.appointment.create({
      data: {
        userId,
        officeId,
        roleId,
        startDate,
        endDate,
        status: AppointmentStatus.ACTIVE,
        scopeType: scope.scopeType,
        stateBaseCode: scope.stateBaseCode,
        createdById: actor.sub,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true, memberStatus: true } },
        office: { select: { id: true, name: true, code: true } },
        role: { select: { id: true, name: true, code: true } },
      },
    });
    await this.audit(actor, 'CREATE_BOARD_APPOINTMENT', {
      appointmentId: appointment.id,
      userId,
      officeId,
      roleId,
      scopeType: scope.scopeType,
      stateBaseCode: scope.stateBaseCode,
    });
    return { success: true, data: appointment };
  }

  async updateAppointmentStatus(id: string, rawStatus: string, actor: AuthenticatedRequest['user']) {
    if (!['ACTIVE', 'SUSPENDED', 'REVOKED'].includes(rawStatus)) {
      throw new BadRequestException('Status must be ACTIVE, SUSPENDED, or REVOKED');
    }
    const status = rawStatus as AppointmentStatus;
    const existing = await this.prisma.appointment.findUnique({
      where: { id },
      include: { user: { select: { id: true, memberStatus: true } } },
    });
    if (!existing) throw new NotFoundException('Appointment not found');
    this.assertAppointmentScope(actor, {
      scopeType: existing.scopeType,
      stateBaseCode: existing.stateBaseCode,
    });
    if (status === AppointmentStatus.ACTIVE) {
      if (existing.user.memberStatus !== MemberStatus.ACTIVE) {
        throw new BadRequestException('The member account must be active before reactivating this appointment');
      }
      const now = new Date();
      if (existing.startDate > now || (existing.endDate && existing.endDate <= now)) {
        throw new BadRequestException('This appointment is outside its valid date range');
      }
      const overlapping = await this.prisma.appointment.findFirst({
        where: {
          id: { not: id },
          userId: existing.userId,
          officeId: existing.officeId,
          status: AppointmentStatus.ACTIVE,
          startDate: { lt: existing.endDate ?? new Date('9999-12-31T23:59:59.999Z') },
          OR: [{ endDate: null }, { endDate: { gt: existing.startDate } }],
        },
        select: { id: true },
      });
      if (overlapping) throw new ConflictException('Another active appointment overlaps this appointment');
    }

    const appointment = await this.prisma.appointment.update({
      where: { id },
      data: { status },
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true, memberStatus: true } },
        office: { select: { id: true, name: true, code: true } },
        role: { select: { id: true, name: true, code: true } },
      },
    });
    await this.audit(actor, 'UPDATE_BOARD_APPOINTMENT_STATUS', {
      appointmentId: id,
      userId: existing.userId,
      previousStatus: existing.status,
      status,
    });
    return { success: true, data: appointment };
  }

  private validateOffice(input: { name: string; code: string; category: string; description?: string | null }) {
    const name = this.requiredString(input.name, 'Office name');
    const code = this.requiredString(input.code, 'Office code').toUpperCase();
    const category = this.requiredString(input.category, 'Category').toUpperCase();
    if (name.length > 120 || code.length > 24 || !/^[A-Z0-9-]+$/.test(code)) {
      throw new BadRequestException('Office name or code is invalid');
    }
    if (!officeCategories.includes(category)) {
      throw new BadRequestException(`Category must be one of: ${officeCategories.join(', ')}`);
    }
    const description = input.description?.trim();
    if (description && description.length > 500) throw new BadRequestException('Description must be 500 characters or fewer');
    return { name, code, category, description: description || null };
  }

  private async validateRole(input: { name: string; code: string; description?: string | null; permissionNames: string[] }) {
    const name = this.requiredString(input.name, 'Role name');
    const code = this.requiredString(input.code, 'Role code').toUpperCase();
    if (name.length > 120 || code.length > 32 || !/^[A-Z0-9-]+$/.test(code)) {
      throw new BadRequestException('Role name or code is invalid');
    }
    const description = input.description?.trim();
    if (description && description.length > 500) throw new BadRequestException('Description must be 500 characters or fewer');
    if (!Array.isArray(input.permissionNames) || input.permissionNames.length > 100) {
      throw new BadRequestException('Choose a valid permission list');
    }
    const names = [...new Set(input.permissionNames)];
    if (names.some((permission) => !permissionNamePattern.test(permission))) {
      throw new BadRequestException('A permission name is invalid');
    }
    const permissions = names.length
      ? await this.prisma.permission.findMany({ where: { name: { in: names } }, select: { id: true, name: true } })
      : [];
    if (permissions.length !== names.length) throw new BadRequestException('One or more selected permissions do not exist');
    return { name, code, description: description || null, permissions };
  }

  private validateScope(scopeType: string, stateBaseCode?: string) {
    if (scopeType === AppointmentScope.NATIONAL) {
      if (stateBaseCode) throw new BadRequestException('National appointments must not specify a chapter');
      return { scopeType: AppointmentScope.NATIONAL, stateBaseCode: null };
    }
    const code = stateBaseCode?.trim().toUpperCase();
    if (scopeType !== AppointmentScope.CHAPTER || !isStateBaseCode(code) || code === 'NAT') {
      throw new BadRequestException('Choose National scope or a valid chapter scope');
    }
    return { scopeType: AppointmentScope.CHAPTER, stateBaseCode: code };
  }

  private assertSuperAdmin(actor: AuthenticatedRequest['user']) {
    if (actor.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only a Super Administrator can change offices or access roles');
    }
  }

  private assertAppointmentScope(
    actor: AuthenticatedRequest['user'],
    appointment: { scopeType: AppointmentScope; stateBaseCode?: string | null },
  ) {
    if (actor.role === 'SUPER_ADMIN') return;
    const chapterCode = this.getChapterCode(actor);
    if (appointment.scopeType !== AppointmentScope.CHAPTER || appointment.stateBaseCode !== chapterCode) {
      throw new ForbiddenException('You can only manage appointments in your assigned chapter');
    }
  }

  private getChapterCode(actor: AuthenticatedRequest['user']) {
    const code = actor.stateBaseCode?.trim().toUpperCase();
    if (actor.role !== 'STATE_ADMIN' || !isStateBaseCode(code) || code === 'NAT') {
      throw new ForbiddenException('A valid chapter administrator account is required');
    }
    return code;
  }

  private parseDate(value: string, field: string) {
    if (typeof value !== 'string' || !value.trim()) throw new BadRequestException(`${field} is required`);
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    let date: Date;
    if (dateOnly) {
      const [, year, month, day] = dateOnly;
      date = new Date(Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        field === 'End date' ? 23 : 0,
        field === 'End date' ? 59 : 0,
        field === 'End date' ? 59 : 0,
        field === 'End date' ? 999 : 0,
      ));
      if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) {
        throw new BadRequestException(`${field} is invalid`);
      }
    } else {
      date = new Date(value);
    }
    if (Number.isNaN(date.getTime())) throw new BadRequestException(`${field} is invalid`);
    return date;
  }

  private requiredString(value: string, field: string) {
    if (typeof value !== 'string' || !value.trim()) throw new BadRequestException(`${field} is required`);
    return value.trim();
  }

  private async audit(actor: AuthenticatedRequest['user'], action: string, details: Prisma.InputJsonObject) {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: actor.sub,
          actorEmail: actor.email,
          action,
          details,
        },
      });
    } catch (error) {
      this.logger.error('Failed to write board-management audit event', error instanceof Error ? error.stack : String(error));
      throw new InternalServerErrorException('The operation could not be recorded in the audit log');
    }
  }

  private rethrowUniqueConflict(error: unknown, message: string): void {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException(message);
    }
  }
}
