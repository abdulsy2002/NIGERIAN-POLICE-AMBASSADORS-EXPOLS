import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { MailService } from '../mail/mail.service';
import { AppointmentStatus, MemberStatus, Prisma, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { getChapterReadScope, resolveStateBase } from '../common/state-bases';
import { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { getPagination, paginatedResult, Pagination } from '../common/pagination';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  private memberScope(actor: AuthenticatedRequest['user']) {
    return actor.role === 'STATE_ADMIN' ? { stateBaseCode: actor.stateBaseCode } : {};
  }

  private memberListWhere(
    role: UserRole,
    scope: string | undefined,
    search?: string,
    status?: string,
  ): Prisma.UserWhereInput {
    const memberStatus = this.parseMemberStatus(status);
    const query = search?.trim();
    if (query && query.length > 100) {
      throw new BadRequestException('Search must be 100 characters or fewer');
    }

    const profileSearch: Prisma.AlumniProfileWhereInput[] = [
      { identityNumber: { contains: query, mode: 'insensitive' } },
      { admissionNumber: { contains: query, mode: 'insensitive' } },
    ];
    const ambassadorSearch: Prisma.AmbassadorProfileWhereInput[] = [
      { identityNumber: { contains: query, mode: 'insensitive' } },
    ];
    const searchConditions: Prisma.UserWhereInput[] = [
      { id: { contains: query, mode: 'insensitive' } },
      { email: { contains: query, mode: 'insensitive' } },
      { fullName: { contains: query, mode: 'insensitive' } },
      { phoneNumber: { contains: query, mode: 'insensitive' } },
      ...(role === UserRole.ALUMNI
        ? [{ alumniProfile: { is: { OR: profileSearch } } }]
        : [{ ambassadorProfile: { is: { OR: ambassadorSearch } } }]),
    ];

    return {
      role,
      ...(scope ? { stateBaseCode: scope } : {}),
      ...(memberStatus ? { memberStatus } : {}),
      ...(query ? { OR: searchConditions } : {}),
    };
  }

  private parseMemberStatus(status?: string): MemberStatus | undefined {
    if (!status || status === 'all') return undefined;
    if (Object.values(MemberStatus).includes(status as MemberStatus)) return status as MemberStatus;
    throw new BadRequestException('Status must be ACTIVE, SUSPENDED, or DELETED');
  }

  async getSummary(actor: AuthenticatedRequest['user'], requestedCode?: string) {
    const chapterScope = getChapterReadScope(actor, requestedCode);
    const memberScopeWhere: Prisma.UserWhereInput = {
      role: { in: [UserRole.ALUMNI, UserRole.AMBASSADOR] },
      ...(chapterScope ? { stateBaseCode: chapterScope } : this.memberScope(actor)),
    };
    const memberWhere: Prisma.UserWhereInput = {
      ...memberScopeWhere,
      memberStatus: MemberStatus.ACTIVE,
    };
    const chapterWhere = chapterScope ? { stateBaseCode: chapterScope } : undefined;
    const isStateAdmin = actor.role === 'STATE_ADMIN';
    const broadcastWhere: Prisma.BroadcastWhereInput | undefined = chapterScope
      ? { OR: [{ sentTo: 'all' }, { sentTo: 'base', targetBaseCode: chapterScope }] }
      : undefined;
    const profileRequestWhere: Prisma.ProfileUpdateRequestWhereInput = {
      status: 'pending',
      ...(chapterScope ? { user: { stateBaseCode: chapterScope } } : {}),
    };
    const appointmentWhere: Prisma.AppointmentWhereInput = {
      status: AppointmentStatus.ACTIVE,
      ...(chapterScope ? { scopeType: 'CHAPTER', stateBaseCode: chapterScope } : {}),
    };

    const documentModel = (this.prisma as unknown as {
      document?: { count: (args?: any) => Promise<number> };
    }).document;

    const [
      members,
      reunions,
      messages,
      pendingMembers,
      suspendedMembers,
      deletedMembers,
      pendingProfileRequests,
      supportTickets,
      paymentSuccess,
      paymentPendingCount,
      broadcasts,
      galleryImages,
      boardMembers,
      activeAppointments,
      offices,
      admins,
      documentsTotal,
      documentsIssued,
      recentRegistrations,
      recentTickets,
      recentActivity,
    ] = await Promise.all([
      this.prisma.user.groupBy({
        by: ['role', 'stateBaseCode', 'stateBaseName'],
        where: memberWhere,
        _count: { _all: true },
      }),
      this.prisma.reunionRegistration.groupBy({
        by: ['stateBaseCode', 'paymentStatus'],
        where: chapterWhere,
        _count: { _all: true },
      }),
      this.prisma.contactMessage.groupBy({
        by: ['stateBaseCode'],
        where: chapterWhere,
        _count: { _all: true },
      }),
      this.prisma.user.groupBy({
        by: ['role'],
        where: { ...memberWhere, isApproved: false },
        _count: { _all: true },
      }),
      this.prisma.user.count({
        where: { ...memberScopeWhere, memberStatus: MemberStatus.SUSPENDED },
      }),
      this.prisma.user.count({
        where: { ...memberScopeWhere, memberStatus: MemberStatus.DELETED },
      }),
      this.prisma.profileUpdateRequest.count({ where: profileRequestWhere }),
      this.prisma.supportTicket.groupBy({
        by: ['status'],
        where: chapterWhere,
        _count: { _all: true },
      }),
      this.prisma.payment.aggregate({
        where: { ...(chapterWhere || {}), status: 'success' },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.payment.count({
        where: { ...(chapterWhere || {}), status: 'pending' },
      }),
      this.prisma.broadcast.count({ where: broadcastWhere }),
      this.prisma.galleryImage.count({ where: chapterWhere }),
      isStateAdmin ? Promise.resolve(0) : this.prisma.boardMember.count(),
      this.prisma.appointment.count({ where: appointmentWhere }),
      this.prisma.office.count(),
      actor.role === 'SUPER_ADMIN'
        ? this.prisma.user.count({
            where: {
              role: { in: [UserRole.SUPER_ADMIN, UserRole.NATIONAL_ADMIN, UserRole.STATE_ADMIN] },
              memberStatus: { not: MemberStatus.DELETED },
            },
          })
        : Promise.resolve(0),
      documentModel
        ? documentModel.count({ where: chapterScope ? { chapterCode: chapterScope } : undefined }).catch(() => 0)
        : Promise.resolve(0),
      documentModel
        ? documentModel
            .count({ where: { ...(chapterScope ? { chapterCode: chapterScope } : {}), status: 'ISSUED' } })
            .catch(() => 0)
        : Promise.resolve(0),
      this.prisma.user.findMany({
        where: memberWhere,
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          isApproved: true,
          stateBaseCode: true,
          stateBaseName: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.supportTicket.findMany({
        where: {
          ...(chapterWhere || {}),
          status: { in: ['open', 'in-progress'] },
        },
        select: {
          id: true,
          subject: true,
          category: true,
          priority: true,
          status: true,
          stateBaseCode: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
      this.prisma.auditLog.findMany({
        where: isStateAdmin ? { actorId: actor.sub } : {},
        select: {
          id: true,
          action: true,
          actorEmail: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
    ]);

    const bases = new Map<
      string,
      { code: string; name: string; alumni: number; ambassadors: number; reunions: number; messages: number }
    >();
    const ensureBase = (code: string, name?: string | null) => {
      const existing = bases.get(code);
      if (existing) {
        if (name && existing.name === code) existing.name = name;
        return existing;
      }
      const created = {
        code,
        name: name || (code === 'NAT' ? 'National' : code),
        alumni: 0,
        ambassadors: 0,
        reunions: 0,
        messages: 0,
      };
      bases.set(code, created);
      return created;
    };

    let alumni = 0;
    let ambassadors = 0;
    for (const memberGroup of members) {
      const count = typeof memberGroup._count === 'object' ? memberGroup._count._all ?? 0 : 0;
      const code = memberGroup.stateBaseCode || 'NAT';
      const base = ensureBase(code, memberGroup.stateBaseName);
      if (memberGroup.role === 'ALUMNI') {
        alumni += count;
        base.alumni += count;
      } else if (memberGroup.role === 'AMBASSADOR') {
        ambassadors += count;
        base.ambassadors += count;
      }
    }

    let reunionTotal = 0;
    let paidReunions = 0;
    for (const group of reunions) {
      const count = group._count?._all ?? 0;
      reunionTotal += count;
      if (group.paymentStatus === 'paid') paidReunions += count;
      const code = group.stateBaseCode || 'NAT';
      ensureBase(code).reunions += count;
    }

    let messageTotal = 0;
    for (const group of messages) {
      const count = group._count?._all ?? 0;
      messageTotal += count;
      const code = group.stateBaseCode || 'NAT';
      ensureBase(code).messages += count;
    }

    let pendingAlumni = 0;
    let pendingAmbassadors = 0;
    for (const group of pendingMembers) {
      const count = typeof group._count === 'object' ? group._count._all ?? 0 : 0;
      if (group.role === UserRole.ALUMNI) pendingAlumni += count;
      else if (group.role === UserRole.AMBASSADOR) pendingAmbassadors += count;
    }

    let openSupportTickets = 0;
    let resolvedSupportTickets = 0;
    let totalSupportTickets = 0;
    for (const ticketGroup of supportTickets) {
      const count = typeof ticketGroup._count === 'object' ? ticketGroup._count._all ?? 0 : 0;
      totalSupportTickets += count;
      if (ticketGroup.status === 'open' || ticketGroup.status === 'in-progress') {
        openSupportTickets += count;
      } else {
        resolvedSupportTickets += count;
      }
    }

    return {
      alumni,
      ambassadors,
      reunions: reunionTotal,
      messages: messageTotal,
      bases: Array.from(bases.values()).sort((a, b) => a.name.localeCompare(b.name)),
      operations: {
        pendingAlumni,
        pendingAmbassadors,
        pendingApprovals: pendingAlumni + pendingAmbassadors,
        pendingProfileRequests,
        openSupportTickets,
        resolvedSupportTickets,
        totalSupportTickets,
        suspendedMembers,
        deletedMembers,
      },
      payments: {
        confirmedCount: paymentSuccess._count?._all ?? 0,
        confirmedAmount: paymentSuccess._sum?.amount ?? 0,
        pendingCount: paymentPendingCount,
        paidReunions,
      },
      engagement: {
        broadcasts,
        galleryImages,
        boardMembers,
        activeAppointments,
        offices,
        admins,
        documentsTotal,
        documentsIssued,
      },
      recentRegistrations,
      recentTickets,
      recentActivity,
      scopeCode: chapterScope || 'ALL',
      generatedAt: new Date().toISOString(),
    };
  }

  private async assertMemberInScope(userId: string, actor: AuthenticatedRequest['user']) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, stateBaseCode: true, memberStatus: true },
    });
    if (!user) throw new NotFoundException('Member not found');
    if (actor.role === 'STATE_ADMIN' && user.stateBaseCode !== actor.stateBaseCode) {
      throw new NotFoundException('Member not found');
    }
    return user;
  }

  async getAlumni(
    actor: AuthenticatedRequest['user'],
    requestedCode?: string,
    pagination: Pagination = getPagination(),
    search?: string,
    status?: string,
  ) {
    const scope = getChapterReadScope(actor, requestedCode);
    const where = this.memberListWhere(UserRole.ALUMNI, scope, search, status);
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true, email: true, fullName: true, phoneNumber: true, role: true, memberStatus: true, isApproved: true,
          stateBaseCode: true, stateBaseName: true, createdAt: true, updatedAt: true,
          alumniProfile: {
            select: {
              id: true, userId: true, otherName: true, gender: true, dateOfBirth: true, nin: true,
              residentialAddress: true, schoolAttended: true, admissionNumber: true, yearOfAdmission: true,
              yearOfGraduation: true, houseHostel: true, positionsHeld: true, highestQualification: true,
              currentOccupation: true, stateOfResidence: true, alumniMember: true, identityNumber: true,
              isVerified: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.take,
      }),
      this.prisma.user.count({ where }),
    ]);
    const data = users.map(({ alumniProfile, ...user }) => ({ ...user, ...alumniProfile, id: user.id, userId: user.id }));
    return paginatedResult(data, total, pagination);
  }

  async getAmbassadors(
    actor: AuthenticatedRequest['user'],
    requestedCode?: string,
    pagination: Pagination = getPagination(),
    search?: string,
    status?: string,
  ) {
    const scope = getChapterReadScope(actor, requestedCode);
    const where = this.memberListWhere(UserRole.AMBASSADOR, scope, search, status);
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true, email: true, fullName: true, phoneNumber: true, role: true, memberStatus: true, isApproved: true,
          stateBaseCode: true, stateBaseName: true, createdAt: true, updatedAt: true,
          ambassadorProfile: {
            select: {
              id: true, userId: true, gender: true, dateOfBirth: true, residentialAddress: true,
              occupation: true, organization: true, position: true, yearsOfExperience: true,
              linkedinWebsite: true, ambassadorType: true, supportCommitment: true, supportType: true,
              whyAmbassador: true, messageToStudents: true, identityNumber: true, isApproved: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.take,
      }),
      this.prisma.user.count({ where }),
    ]);
    const data = users.map(({ ambassadorProfile, ...user }) => ({ ...user, ...ambassadorProfile, id: user.id, userId: user.id }));
    return paginatedResult(data, total, pagination);
  }

  async getReunionRegistrations(actor: AuthenticatedRequest['user'], requestedCode?: string, pagination: Pagination = getPagination()) {
    const scope = getChapterReadScope(actor, requestedCode);
    const where = scope ? { stateBaseCode: scope } : undefined;
    const [data, total] = await Promise.all([
      this.prisma.reunionRegistration.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: pagination.skip, take: pagination.take,
      }),
      this.prisma.reunionRegistration.count({ where }),
    ]);
    return paginatedResult(data, total, pagination);
  }

  async getMemberDetails(id: string, role: 'ALUMNI' | 'AMBASSADOR', actor: AuthenticatedRequest['user']) {
    const member = await this.assertMemberInScope(id, actor);
    if (member.role !== role) throw new NotFoundException('Member not found');
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { alumniProfile: role === 'ALUMNI', ambassadorProfile: role === 'AMBASSADOR' },
    });
    if (!user) throw new NotFoundException('Member not found');
    const { passwordHash, alumniProfile, ambassadorProfile, ...safeUser } = user;
    return { ...safeUser, ...(alumniProfile || ambassadorProfile), id: safeUser.id, userId: safeUser.id };
  }

  async updateMemberStatus(id: string, status: string, actor: AuthenticatedRequest['user'], expectedRole?: UserRole) {
    const memberStatus = this.parseMemberStatus(status);
    if (!memberStatus) throw new BadRequestException('A member status is required');

    const user = await this.assertMemberInScope(id, actor);
    if (
      (user.role !== UserRole.ALUMNI && user.role !== UserRole.AMBASSADOR)
      || (expectedRole && user.role !== expectedRole)
    ) {
      throw new NotFoundException('Member not found');
    }

    const updated = await this.prisma.$transaction(async (transaction) => {
      const member = await transaction.user.update({
        where: { id: user.id },
        data: { memberStatus },
        select: { id: true, memberStatus: true },
      });
      await transaction.refreshSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return member;
    });

    await this.logAudit(actor.email, 'UPDATE_MEMBER_STATUS', {
      memberId: user.id,
      previousStatus: user.memberStatus,
      status: updated.memberStatus,
    }, actor.sub);
    return { success: true, data: updated, message: `Member status updated to ${updated.memberStatus}.` };
  }

  async getBroadcasts(actor: AuthenticatedRequest['user'], pagination: Pagination = getPagination()) {
    const where = actor.role === 'STATE_ADMIN'
      ? { OR: [{ sentTo: 'all' }, { sentTo: 'base', targetBaseCode: actor.stateBaseCode }] }
      : {};
    const [data, total] = await Promise.all([
      this.prisma.broadcast.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: pagination.skip,
        take: pagination.take,
      }),
      this.prisma.broadcast.count({ where }),
    ]);
    return paginatedResult(data, total, pagination);
  }

  async getProfileUpdateRequests(actor: AuthenticatedRequest['user'], pagination: Pagination = getPagination()) {
    const where = {
      status: 'pending',
      ...(actor.role === 'STATE_ADMIN' ? { user: { stateBaseCode: actor.stateBaseCode } } : {}),
    };
    const [requests, total] = await Promise.all([
      this.prisma.profileUpdateRequest.findMany({
        where,
        include: { user: { select: { fullName: true, email: true, role: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: pagination.skip,
        take: pagination.take,
      }),
      this.prisma.profileUpdateRequest.count({ where }),
    ]);
    const data = requests.map(({ user, ...request }) => ({
      ...request,
      _id: request.id,
      userName: user.fullName,
      userEmail: user.email,
      userType: user.role.toLowerCase(),
    }));
    return paginatedResult(data, total, pagination);
  }

  async processProfileUpdateRequest(id: string, action: 'approve' | 'reject', actor: AuthenticatedRequest['user']) {
    if (action !== 'approve' && action !== 'reject') throw new BadRequestException('Action must be approve or reject');
    const request = await this.prisma.profileUpdateRequest.findUnique({
      where: { id },
      include: { user: { select: { id: true, role: true, stateBaseCode: true } } },
    });
    if (!request) throw new NotFoundException('Profile update request not found');
    if (actor.role === 'STATE_ADMIN' && request.user.stateBaseCode !== actor.stateBaseCode) {
      throw new NotFoundException('Profile update request not found');
    }
    if (request.status !== 'pending') throw new ConflictException('This profile update request has already been processed');

    const changes = request.requestedChanges as Record<string, unknown>;
    const allowedFields = new Set(['fullName', 'email', 'schoolAttended']);
    if (!changes || Object.keys(changes).some((field) => !allowedFields.has(field))) {
      throw new BadRequestException('The stored profile update request contains invalid fields');
    }

    await this.prisma.$transaction(async (tx) => {
      if (action === 'approve') {
        const userChanges: { fullName?: string; email?: string } = {};
        if (typeof changes.fullName === 'string') userChanges.fullName = changes.fullName;
        if (typeof changes.email === 'string') {
          const email = changes.email.trim().toLowerCase();
          const existingUser = await tx.user.findUnique({ where: { email }, select: { id: true } });
          if (existingUser && existingUser.id !== request.user.id) {
            throw new ConflictException('That email address is already in use');
          }
          userChanges.email = email;
        }
        if (Object.keys(userChanges).length) {
          await tx.user.update({ where: { id: request.user.id }, data: userChanges });
        }
        if (typeof changes.schoolAttended === 'string') {
          if (request.user.role !== 'ALUMNI') {
            throw new BadRequestException('Only alumni can update their school attended');
          }
          await tx.alumniProfile.upsert({
            where: { userId: request.user.id },
            create: { userId: request.user.id, schoolAttended: changes.schoolAttended },
            update: { schoolAttended: changes.schoolAttended },
          });
        }
      }

      await tx.profileUpdateRequest.update({
        where: { id },
        data: { status: action === 'approve' ? 'approved' : 'rejected', processedAt: new Date(), processedBy: actor.sub },
      });
    });

    await this.logAudit(actor.email, `${action.toUpperCase()}_PROFILE_UPDATE`, {
      requestId: id,
      userId: request.user.id,
      changes: action === 'approve' ? changes : undefined,
    }, actor.sub);
    return { success: true, message: `Profile update request ${action}d successfully.` };
  }

  async createBroadcast(data: { subject: string; message: string; sentTo?: string; targetBaseCode?: string; targetBaseName?: string }, actor: AuthenticatedRequest['user']) {
    let sentTo = data.sentTo || 'all';
    let targetBaseCode = data.targetBaseCode || null;
    let targetBaseName = data.targetBaseName || null;
    if (sentTo !== 'all' && sentTo !== 'base') {
      throw new BadRequestException('Broadcast audience must be all or a state base');
    }
    if (actor.role === 'STATE_ADMIN') {
      if (sentTo !== 'base' || (targetBaseCode && targetBaseCode !== actor.stateBaseCode)) {
        throw new BadRequestException('State administrators can only broadcast to their assigned state base');
      }
      sentTo = 'base';
      targetBaseCode = actor.stateBaseCode!;
      targetBaseName = actor.stateBaseName || targetBaseCode;
    } else if (sentTo === 'base') {
      if (!targetBaseCode) throw new BadRequestException('Select a state base for this broadcast');
      const stateBase = resolveStateBase({ stateBaseCode: targetBaseCode });
      targetBaseCode = stateBase.stateBaseCode;
      targetBaseName = stateBase.stateBaseName;
    } else {
      targetBaseCode = null;
      targetBaseName = null;
    }
    const broadcast = await this.prisma.broadcast.create({
      data: {
        subject: data.subject,
        message: data.message,
        sentTo,
        targetBaseCode,
        targetBaseName,
        sentBy: actor.email,
      },
    });
    await this.logAudit(actor.email, 'CREATE_BROADCAST', {
      broadcastId: broadcast.id,
      sentTo: broadcast.sentTo,
      targetBaseCode: broadcast.targetBaseCode,
    }, actor.sub);
    return broadcast;
  }

  private async generateIdentityNumber(type: 'alumni' | 'ambassador', stateBaseCode?: string | null, stateBaseName?: string | null): Promise<string> {
    let chapter = 'NAT';
    if (stateBaseName) {
      chapter = stateBaseName.replace(/\s*base$/i, '').trim().toUpperCase();
    } else if (stateBaseCode) {
      chapter = stateBaseCode.toUpperCase();
    }
    const year = new Date().getFullYear();
    // Count existing members of this type for sequential numbering
    const count = type === 'alumni'
      ? await this.prisma.alumniProfile.count({ where: { identityNumber: { not: null } } })
      : await this.prisma.ambassadorProfile.count({ where: { identityNumber: { not: null } } });
    const seq = String(count + 1).padStart(4, '0');
    return `NPAE/${chapter}/${year}/${seq}`;
  }

  async logAudit(actorEmail: string, action: string, details?: any, actorId?: string) {
    try {
      return await this.prisma.auditLog.create({
        data: {
          actorEmail,
          actorId,
          action,
          details: details ? details : undefined,
        },
      });
    } catch (err) {
      this.logger.error('Failed to write audit event', err instanceof Error ? err.stack : String(err));
      throw new InternalServerErrorException('The operation could not be recorded in the audit log');
    }
  }

  async approveUser(userId: string, userType: 'alumni' | 'ambassador', actor: AuthenticatedRequest['user']) {
    const target = await this.assertMemberInScope(userId, actor);
    if ((userType === 'alumni' && target.role !== 'ALUMNI') || (userType === 'ambassador' && target.role !== 'AMBASSADOR')) {
      throw new BadRequestException('Member type does not match the selected approval action');
    }
    // Mark the user as approved so they can log in
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { isApproved: true },
      select: { email: true, fullName: true, stateBaseCode: true, stateBaseName: true },
    });

    // Generate a unique identity number formatted as NPAE/STATE CHAPTER/YEAR/0001
    const identityNumber = await this.generateIdentityNumber(userType, user.stateBaseCode, user.stateBaseName);

    let profileResult: any;
    if (userType === 'alumni') {
      profileResult = await this.prisma.alumniProfile.update({
        where: { userId },
        data: { isVerified: true, identityNumber },
      });
    } else {
      profileResult = await this.prisma.ambassadorProfile.update({
        where: { userId },
        data: { isApproved: true, identityNumber },
      });
    }
    const emailSent = await this.mail.sendWelcomeEmail({
      to: user.email,
      fullName: user.fullName,
      identityNumber,
      memberType: userType,
    });

    // Record audit log
    await this.logAudit(actor.email, userType === 'alumni' ? 'APPROVE_ALUMNI' : 'APPROVE_AMBASSADOR', {
      userId,
      targetEmail: user.email,
      fullName: user.fullName,
      identityNumber,
      chapter: user.stateBaseName || user.stateBaseCode || 'NAT',
    }, actor.sub);

    return {
      success: true,
      data: { ...profileResult, identityNumber },
      emailSent,
      message: emailSent
        ? `${userType === 'alumni' ? 'Alumni' : 'Ambassador'} approved successfully.`
        : `${userType === 'alumni' ? 'Alumni' : 'Ambassador'} approved, but the welcome email could not be sent.`,
    };
  }

  async deleteAlumni(id: string, actor: AuthenticatedRequest['user']) {
    const profile = await this.prisma.alumniProfile.findFirst({
      where: { OR: [{ id }, { userId: id }] },
      select: { userId: true },
    });
    return this.updateMemberStatus(profile?.userId ?? id, MemberStatus.DELETED, actor, UserRole.ALUMNI);
  }

  async deleteAmbassador(id: string, actor: AuthenticatedRequest['user']) {
    const profile = await this.prisma.ambassadorProfile.findFirst({
      where: { OR: [{ id }, { userId: id }] },
      select: { userId: true },
    });
    return this.updateMemberStatus(profile?.userId ?? id, MemberStatus.DELETED, actor, UserRole.AMBASSADOR);
  }

  async getBoardMembers() {
    return this.prisma.boardMember.findMany({ orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }] });
  }

  async createBoardMember(data: { name: string; role: string; bio: string; photoUrl: string; isFeatured?: boolean; linkedin?: string; twitter?: string }, adminEmail: string, adminId: string) {
    const created = await this.prisma.boardMember.create({ data: { ...data, isFeatured: !!data.isFeatured } });
    await this.logAudit(adminEmail, 'CREATE_LEADERSHIP', { name: data.name, role: data.role }, adminId);
    return created;
  }

  async updateBoardMember(id: string, data: Partial<{ name: string; role: string; bio: string; photoUrl: string; isFeatured: boolean; linkedin: string; twitter: string }>, adminEmail: string, adminId: string) {
    const updated = await this.prisma.boardMember.update({ where: { id }, data });
    await this.logAudit(adminEmail, 'UPDATE_LEADERSHIP', { memberId: id, name: data.name }, adminId);
    return updated;
  }

  async deleteBoardMember(id: string, adminEmail: string, adminId: string) {
    await this.prisma.boardMember.delete({ where: { id } });
    await this.logAudit(adminEmail, 'DELETE_LEADERSHIP', { memberId: id }, adminId);
    return { success: true, message: 'Board member deleted successfully.' };
  }

  async getAdmins() {
    return this.prisma.user.findMany({
      where: {
        role: { in: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'STATE_ADMIN'] },
        memberStatus: { not: MemberStatus.DELETED },
      },
      select: { id: true, email: true, fullName: true, phoneNumber: true, role: true, stateBaseCode: true, stateBaseName: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAdmin(data: {
    fullName?: string;
    email: string;
    password?: string;
    role: string;
    stateBase?: string;
    stateBaseCode?: string;
    stateBaseName?: string;
    upgradeExisting?: boolean;
  }, actor: AuthenticatedRequest['user']) {
    if (actor.role !== 'SUPER_ADMIN') throw new BadRequestException('Only a super administrator can create admin accounts');
    const role = typeof data.role === 'string' ? data.role.trim().toUpperCase() : '';
    if (role !== 'NATIONAL_ADMIN' && role !== 'STATE_ADMIN') {
      throw new BadRequestException('Only state and national administrator roles can be created');
    }
    if (data.upgradeExisting === true) {
      return this.upgradeExistingMemberToAdmin(data, role, actor);
    }
    const fullName = typeof data.fullName === 'string' ? data.fullName.trim() : '';
    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    const password = typeof data.password === 'string' ? data.password : '';
    if (!fullName) throw new BadRequestException('Full name is required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('A valid email address is required');
    if (password.length < 6) throw new BadRequestException('Password must be at least 6 characters');
    const stateBase = role === 'STATE_ADMIN' ? resolveStateBase(data) : { stateBaseCode: null, stateBaseName: null };
    if (role === 'STATE_ADMIN' && stateBase.stateBaseCode === 'NAT') {
      throw new BadRequestException('A state administrator must be assigned to a state base');
    }
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('An account with this email already exists');
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    let admin;
    try {
      admin = await this.prisma.user.create({
        data: { email, fullName, passwordHash, role, ...stateBase },
        select: { id: true, email: true, fullName: true, role: true, stateBaseCode: true, stateBaseName: true, createdAt: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }
    await this.logAudit(actor.email, 'CREATE_ADMIN', { newAdminEmail: email, role, stateBaseCode: stateBase.stateBaseCode }, actor.sub);
    return { success: true, data: admin, message: 'Admin account created successfully.' };
  }

  private async upgradeExistingMemberToAdmin(
    data: { email: string; stateBase?: string; stateBaseCode?: string; stateBaseName?: string },
    role: 'NATIONAL_ADMIN' | 'STATE_ADMIN',
    actor: AuthenticatedRequest['user'],
  ) {
    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Enter the email address of an existing member');
    }
    const stateBase = role === 'STATE_ADMIN'
      ? resolveStateBase(data)
      : { stateBaseCode: null, stateBaseName: null };
    if (role === 'STATE_ADMIN' && stateBase.stateBaseCode === 'NAT') {
      throw new BadRequestException('A state administrator must be assigned to a state base');
    }

    return this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.user.findUnique({
        where: { email },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          memberStatus: true,
          isApproved: true,
          stateBaseCode: true,
          stateBaseName: true,
        },
      });
      if (!existing) throw new NotFoundException('No existing account was found for this email');
      if (existing.role !== UserRole.ALUMNI && existing.role !== UserRole.AMBASSADOR) {
        throw new ConflictException('This email already belongs to an administrator or a non-member account');
      }
      if (existing.memberStatus !== MemberStatus.ACTIVE || !existing.isApproved) {
        throw new BadRequestException('Only active, approved members can be upgraded to administrator');
      }

      const updated = await transaction.user.updateMany({
        where: {
          id: existing.id,
          role: existing.role,
          memberStatus: MemberStatus.ACTIVE,
          isApproved: true,
        },
        data: { role, ...stateBase },
      });
      if (updated.count !== 1) {
        throw new ConflictException('The member account changed while it was being upgraded. Please retry.');
      }
      const admin = await transaction.user.findUnique({
        where: { id: existing.id },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          stateBaseCode: true,
          stateBaseName: true,
          createdAt: true,
        },
      });
      await transaction.refreshSession.updateMany({
        where: { userId: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await transaction.auditLog.create({
        data: {
          actorId: actor.sub,
          actorEmail: actor.email,
          action: 'UPGRADE_MEMBER_TO_ADMIN',
          details: {
            memberId: existing.id,
            email,
            previousRole: existing.role,
            role,
            previousStateBaseCode: existing.stateBaseCode,
            stateBaseCode: stateBase.stateBaseCode,
          },
        },
      });

      return {
        success: true,
        data: admin,
        message: 'Existing member account upgraded successfully. They can sign in with their existing password.',
      };
    });
  }

  private async softDeleteAdmin(id: string) {
    // Retain board appointment history and member profiles instead of cascading or failing on Restrict FKs.
    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: { id },
        data: { memberStatus: MemberStatus.DELETED },
      });
      await transaction.refreshSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await transaction.appointment.updateMany({
        where: {
          userId: id,
          status: { in: [AppointmentStatus.ACTIVE, AppointmentStatus.SUSPENDED] },
        },
        data: { status: AppointmentStatus.REVOKED },
      });
    });
  }

  async deleteAdmin(id: string, actor: AuthenticatedRequest['user']) {
    if (actor.role !== 'SUPER_ADMIN') throw new BadRequestException('Only a super administrator can delete admin accounts');
    if (id === actor.sub) throw new BadRequestException('You cannot delete your own admin account.');
    const admin = await this.prisma.user.findUnique({
      where: { id },
      select: {
        role: true,
        email: true,
        memberStatus: true,
        _count: { select: { appointments: true } },
        alumniProfile: { select: { id: true } },
        ambassadorProfile: { select: { id: true } },
      },
    });
    if (
      !admin
      || !['SUPER_ADMIN', 'NATIONAL_ADMIN', 'STATE_ADMIN'].includes(admin.role)
      || admin.memberStatus === MemberStatus.DELETED
    ) {
      throw new NotFoundException('Admin not found.');
    }
    if (admin.role === 'SUPER_ADMIN') throw new BadRequestException('Super administrator accounts cannot be deleted here.');

    const hasProtectedHistory = (admin._count?.appointments ?? 0) > 0
      || Boolean(admin.alumniProfile || admin.ambassadorProfile);
    let softDeleted = false;

    if (hasProtectedHistory) {
      await this.softDeleteAdmin(id);
      softDeleted = true;
    } else {
      try {
        await this.prisma.user.delete({ where: { id } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
          await this.softDeleteAdmin(id);
          softDeleted = true;
        } else {
          throw error;
        }
      }
    }

    await this.logAudit(
      actor.email,
      'DELETE_ADMIN',
      { deletedAdminId: id, deletedAdminEmail: admin.email, softDeleted },
      actor.sub,
    );
    return { success: true, message: 'Admin deleted successfully.' };
  }

  async getAuditLogs(limit = 100, actor?: AuthenticatedRequest['user']) {
    const safeLimit = Number.isInteger(limit) ? Math.max(1, Math.min(limit, 500)) : 100;
    return this.prisma.auditLog.findMany({
      where: actor?.role === 'STATE_ADMIN' ? { actorId: actor.sub } : {},
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });
  }
}
