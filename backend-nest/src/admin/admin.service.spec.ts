import { ConflictException, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma.service';
import { AdminService } from './admin.service';

describe('AdminService audit logging', () => {
  const auditLog = { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) };
  const prisma = {
    auditLog,
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
    },
    refreshSession: { updateMany: jest.fn() },
    appointment: { updateMany: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    $transaction: jest.fn(),
    reunionRegistration: { groupBy: jest.fn() },
    contactMessage: { groupBy: jest.fn() },
    profileUpdateRequest: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    alumniProfile: { findFirst: jest.fn(), count: jest.fn(), update: jest.fn() },
    ambassadorProfile: { findFirst: jest.fn(), count: jest.fn(), update: jest.fn() },
    broadcast: { findMany: jest.fn(), create: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    supportTicket: { groupBy: jest.fn().mockResolvedValue([]), findMany: jest.fn().mockResolvedValue([]) },
    payment: { aggregate: jest.fn().mockResolvedValue({ _count: { _all: 0 }, _sum: { amount: 0 } }), count: jest.fn().mockResolvedValue(0) },
    galleryImage: { count: jest.fn().mockResolvedValue(0) },
    boardMember: { count: jest.fn().mockResolvedValue(0) },
    office: { count: jest.fn().mockResolvedValue(0) },
    document: { count: jest.fn().mockResolvedValue(0) },
  } as unknown as PrismaService;
  const mail = {} as MailService;
  let service: AdminService;

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    auditLog.create.mockResolvedValue({ id: 'audit-1' });
    service = new AdminService(prisma, mail);
  });

  it('records both authenticated admin identity fields', async () => {
    auditLog.create.mockResolvedValue({ id: 'audit-1' });

    await service.logAudit('admin@example.com', 'UPDATE_LEADERSHIP', { memberId: 'member-1' }, 'admin-1');

    expect(auditLog.create).toHaveBeenCalledWith({
      data: {
        actorEmail: 'admin@example.com',
        actorId: 'admin-1',
        action: 'UPDATE_LEADERSHIP',
        details: { memberId: 'member-1' },
      },
    });
  });

  it('surfaces and logs audit persistence failures', async () => {
    auditLog.create.mockRejectedValue(new Error('database unavailable'));
    const loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await expect(service.logAudit('admin@example.com', 'DELETE_ADMIN'))
      .rejects.toBeInstanceOf(InternalServerErrorException);
    expect(loggerError).toHaveBeenCalledWith('Failed to write audit event', expect.any(String));
  });

  it('scopes state administrator member queries to their assigned base', async () => {
    const userModel = prisma.user as unknown as { findMany: jest.Mock };
    userModel.findMany.mockResolvedValue([]);

    await service.getAlumni({
      sub: 'admin-1',
      email: 'admin@example.com',
      role: 'STATE_ADMIN',
      sessionId: 'session-1',
      stateBaseCode: 'KNC',
    });

    expect(userModel.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { role: 'ALUMNI', stateBaseCode: 'KNC' },
    }));
  });

  it('builds overview counts without loading member profiles', async () => {
    const userModel = prisma.user as unknown as { groupBy: jest.Mock; findMany: jest.Mock; count: jest.Mock };
    const reunionModel = prisma.reunionRegistration as unknown as { groupBy: jest.Mock };
    const contactModel = prisma.contactMessage as unknown as { groupBy: jest.Mock };
    const supportModel = prisma.supportTicket as unknown as { groupBy: jest.Mock; findMany: jest.Mock };
    const paymentModel = prisma.payment as unknown as { aggregate: jest.Mock; count: jest.Mock };
    const profileReqModel = prisma.profileUpdateRequest as unknown as { count: jest.Mock };
    const broadcastModel = prisma.broadcast as unknown as { count: jest.Mock };
    const galleryModel = prisma.galleryImage as unknown as { count: jest.Mock };
    const appointmentModel = prisma.appointment as unknown as { count: jest.Mock };
    const officeModel = prisma.office as unknown as { count: jest.Mock };
    const documentModel = prisma.document as unknown as { count: jest.Mock };

    userModel.groupBy
      .mockResolvedValueOnce([
        { role: 'ALUMNI', stateBaseCode: 'KNC', stateBaseName: 'Kano Base', _count: { _all: 3 } },
        { role: 'AMBASSADOR', stateBaseCode: 'KNC', stateBaseName: 'Kano Base', _count: { _all: 2 } },
      ])
      .mockResolvedValueOnce([{ role: 'ALUMNI', _count: { _all: 1 } }]);
    userModel.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    userModel.findMany.mockResolvedValue([]);
    reunionModel.groupBy.mockResolvedValue([{ stateBaseCode: 'KNC', paymentStatus: 'paid', _count: { _all: 4 } }]);
    contactModel.groupBy.mockResolvedValue([{ stateBaseCode: 'KNC', _count: { _all: 5 } }]);
    supportModel.groupBy.mockResolvedValue([{ status: 'open', _count: { _all: 2 } }]);
    supportModel.findMany.mockResolvedValue([]);
    paymentModel.aggregate.mockResolvedValue({ _count: { _all: 3 }, _sum: { amount: 15000 } });
    paymentModel.count.mockResolvedValue(1);
    profileReqModel.count.mockResolvedValue(2);
    broadcastModel.count.mockResolvedValue(4);
    galleryModel.count.mockResolvedValue(7);
    appointmentModel.count.mockResolvedValue(2);
    officeModel.count.mockResolvedValue(15);
    documentModel.count.mockResolvedValueOnce(6).mockResolvedValueOnce(4);
    auditLog.findMany.mockResolvedValue([]);

    await expect(service.getSummary({
      sub: 'admin-1',
      email: 'admin@example.com',
      role: 'STATE_ADMIN',
      sessionId: 'session-1',
      stateBaseCode: 'KNC',
    })).resolves.toMatchObject({
      alumni: 3,
      ambassadors: 2,
      reunions: 4,
      messages: 5,
      bases: [{ code: 'KNC', name: 'Kano Base', alumni: 3, ambassadors: 2, reunions: 4, messages: 5 }],
      operations: {
        pendingAlumni: 1,
        pendingAmbassadors: 0,
        pendingApprovals: 1,
        pendingProfileRequests: 2,
        openSupportTickets: 2,
        resolvedSupportTickets: 0,
        totalSupportTickets: 2,
        suspendedMembers: 1,
        deletedMembers: 0,
      },
      payments: {
        confirmedCount: 3,
        confirmedAmount: 15000,
        pendingCount: 1,
        paidReunions: 4,
      },
      engagement: {
        broadcasts: 4,
        galleryImages: 7,
        boardMembers: 0,
        activeAppointments: 2,
        offices: 15,
        admins: 0,
        documentsTotal: 6,
        documentsIssued: 4,
      },
      scopeCode: 'KNC',
    });
    expect(userModel.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      where: { role: { in: ['ALUMNI', 'AMBASSADOR'] }, memberStatus: 'ACTIVE', stateBaseCode: 'KNC' },
    }));
    expect(userModel.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.not.objectContaining({ alumniProfile: true, ambassadorProfile: true, passwordHash: true }),
      take: 5,
    }));
  });

  it('updates member status, revokes sessions, and writes an audit event', async () => {
    const tx = {
      user: { update: jest.fn().mockResolvedValue({ id: 'member-1', memberStatus: 'SUSPENDED' }) },
      refreshSession: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
    };
    (prisma as unknown as { $transaction: jest.Mock }).$transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    (prisma.user as unknown as { findUnique: jest.Mock }).findUnique.mockResolvedValue({
      id: 'member-1',
      role: 'ALUMNI',
      stateBaseCode: 'KNC',
      memberStatus: 'ACTIVE',
    });

    await expect(service.updateMemberStatus('member-1', 'SUSPENDED', {
      sub: 'admin-1',
      email: 'admin@example.com',
      role: 'STATE_ADMIN',
      sessionId: 'session-1',
      stateBaseCode: 'KNC',
    })).resolves.toMatchObject({ success: true, data: { memberStatus: 'SUSPENDED' } });

    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'member-1' },
      data: { memberStatus: 'SUSPENDED' },
      select: { id: true, memberStatus: true },
    });
    expect(tx.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'member-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'UPDATE_MEMBER_STATUS',
        details: expect.objectContaining({ previousStatus: 'ACTIVE', status: 'SUSPENDED' }),
      }),
    }));
  });

  it('filters member lists by name and account status', async () => {
    const userModel = prisma.user as unknown as { findMany: jest.Mock };
    userModel.findMany.mockResolvedValue([]);

    await service.getAlumni({
      sub: 'admin-1',
      email: 'admin@example.com',
      role: 'NATIONAL_ADMIN',
      sessionId: 'session-1',
    }, undefined, undefined, 'Jane', 'SUSPENDED');

    expect(userModel.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        role: 'ALUMNI',
        memberStatus: 'SUSPENDED',
        OR: expect.arrayContaining([
          { fullName: { contains: 'Jane', mode: 'insensitive' } },
          { email: { contains: 'Jane', mode: 'insensitive' } },
        ]),
      }),
    }));
  });

  it('soft-deletes members rather than removing their user records', async () => {
    const tx = {
      user: { update: jest.fn().mockResolvedValue({ id: 'member-1', memberStatus: 'DELETED' }) },
      refreshSession: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    (prisma as unknown as { $transaction: jest.Mock }).$transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    (prisma.user as unknown as { findUnique: jest.Mock }).findUnique.mockResolvedValue({
      id: 'member-1',
      role: 'ALUMNI',
      stateBaseCode: 'KNC',
      memberStatus: 'ACTIVE',
    });
    (prisma.alumniProfile as unknown as { findFirst: jest.Mock }).findFirst.mockResolvedValue({ userId: 'member-1' });

    await service.deleteAlumni('member-1', {
      sub: 'admin-1',
      email: 'admin@example.com',
      role: 'NATIONAL_ADMIN',
      sessionId: 'session-1',
    });

    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'member-1' },
      data: { memberStatus: 'DELETED' },
    }));
    expect((prisma.user as unknown as { delete: jest.Mock }).delete).not.toHaveBeenCalled();
  });

  it('does not let state administrators approve members from another base', async () => {
    const userModel = prisma.user as unknown as { findUnique: jest.Mock; update: jest.Mock };
    userModel.findUnique.mockResolvedValue({ id: 'member-1', role: 'ALUMNI', stateBaseCode: 'LOS' });

    await expect(service.approveUser('member-1', 'alumni', {
      sub: 'admin-1',
      email: 'admin@example.com',
      role: 'STATE_ADMIN',
      sessionId: 'session-1',
      stateBaseCode: 'KNC',
    })).rejects.toThrow('Member not found');
    expect(userModel.update).not.toHaveBeenCalled();
  });

  it('rejects invalid state assignment when creating a state administrator', async () => {
    await expect(service.createAdmin({
      fullName: 'State Admin',
      email: 'state@example.com',
      password: 'password',
      role: 'STATE_ADMIN',
      stateBase: 'Not a State',
    }, {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).rejects.toThrow('Select a valid state base');
  });

  it('normalizes the state-admin role and persists its selected chapter', async () => {
    const userModel = prisma.user as unknown as { findUnique: jest.Mock; create: jest.Mock };
    userModel.findUnique.mockResolvedValue(null);
    userModel.create.mockResolvedValue({
      id: 'state-admin-1',
      email: 'state@example.com',
      fullName: 'State Admin',
      role: 'STATE_ADMIN',
      stateBaseCode: 'KNC',
      stateBaseName: 'Kano Base',
      createdAt: new Date(),
    });

    await expect(service.createAdmin({
      fullName: ' State Admin ',
      email: ' STATE@example.com ',
      password: 'password123',
      role: 'state_admin',
      stateBase: 'Kano',
    }, {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).resolves.toEqual(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ role: 'STATE_ADMIN', stateBaseCode: 'KNC' }),
    }));

    expect(userModel.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        email: 'state@example.com',
        fullName: 'State Admin',
        role: 'STATE_ADMIN',
        stateBaseCode: 'KNC',
      }),
    }));
  });

  it('returns a conflict when an admin email already exists', async () => {
    const userModel = prisma.user as unknown as { findUnique: jest.Mock; create: jest.Mock };
    userModel.findUnique.mockResolvedValue({ id: 'existing-user' });

    await expect(service.createAdmin({
      fullName: 'State Admin',
      email: 'state@example.com',
      password: 'password123',
      role: 'STATE_ADMIN',
      stateBase: 'Kano',
    }, {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(userModel.create).not.toHaveBeenCalled();
  });

  it('upgrades an existing approved member without changing their password', async () => {
    const existing = {
      id: 'member-1',
      email: 'member@example.com',
      fullName: 'Existing Member',
      role: 'ALUMNI',
      memberStatus: 'ACTIVE',
      isApproved: true,
      stateBaseCode: 'KNC',
      stateBaseName: 'Kano Base',
    };
    const transaction = {
      user: {
        findUnique: jest.fn()
          .mockResolvedValueOnce(existing)
          .mockResolvedValueOnce({
            id: 'member-1',
            email: existing.email,
            fullName: existing.fullName,
            role: 'STATE_ADMIN',
            stateBaseCode: 'LOS',
            stateBaseName: 'Lagos Base',
            createdAt: new Date(),
          }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      refreshSession: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      auditLog: { create: jest.fn().mockResolvedValue({ id: 'audit-2' }) },
    };
    (prisma as unknown as { $transaction: jest.Mock }).$transaction.mockImplementation(
      (callback: (client: typeof transaction) => Promise<unknown>) => callback(transaction),
    );

    await expect(service.createAdmin({
      email: existing.email,
      role: 'STATE_ADMIN',
      stateBase: 'Lagos',
      upgradeExisting: true,
    }, {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).resolves.toEqual(expect.objectContaining({
      success: true,
      data: expect.objectContaining({
        id: 'member-1',
        role: 'STATE_ADMIN',
        stateBaseCode: 'LOS',
      }),
      message: expect.stringContaining('existing password'),
    }));

    expect(transaction.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'member-1',
        role: 'ALUMNI',
        memberStatus: 'ACTIVE',
        isApproved: true,
      },
      data: {
        role: 'STATE_ADMIN',
        stateBaseCode: 'LOS',
        stateBaseName: 'Lagos Base',
      },
    });
    expect(transaction.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'member-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'UPGRADE_MEMBER_TO_ADMIN',
        actorId: 'root-1',
      }),
    }));
  });

  it('does not upgrade a suspended member', async () => {
    const transaction = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'member-1',
          email: 'member@example.com',
          fullName: 'Existing Member',
          role: 'ALUMNI',
          memberStatus: 'SUSPENDED',
          isApproved: true,
        }),
        updateMany: jest.fn(),
      },
    };
    (prisma as unknown as { $transaction: jest.Mock }).$transaction.mockImplementation(
      (callback: (client: typeof transaction) => Promise<unknown>) => callback(transaction),
    );

    await expect(service.createAdmin({
      email: 'member@example.com',
      role: 'STATE_ADMIN',
      stateBase: 'Kano',
      upgradeExisting: true,
    }, {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).rejects.toThrow('Only active, approved members can be upgraded');
    expect(transaction.user.updateMany).not.toHaveBeenCalled();
  });

  it('excludes soft-deleted admin accounts when listing admins', async () => {
    const userModel = prisma.user as unknown as { findMany: jest.Mock };
    userModel.findMany.mockResolvedValue([]);

    await service.getAdmins();

    expect(userModel.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        role: { in: ['SUPER_ADMIN', 'NATIONAL_ADMIN', 'STATE_ADMIN'] },
        memberStatus: { not: 'DELETED' },
      },
    }));
  });

  it('hard-deletes a standalone admin without appointment history or member profile', async () => {
    const userModel = prisma.user as unknown as { findUnique: jest.Mock; delete: jest.Mock };
    userModel.findUnique.mockResolvedValue({
      role: 'STATE_ADMIN',
      email: 'state@example.com',
      memberStatus: 'ACTIVE',
      _count: { appointments: 0 },
      alumniProfile: null,
      ambassadorProfile: null,
    });
    userModel.delete.mockResolvedValue({ id: 'admin-2' });

    await expect(service.deleteAdmin('admin-2', {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).resolves.toEqual({ success: true, message: 'Admin deleted successfully.' });

    expect(userModel.delete).toHaveBeenCalledWith({ where: { id: 'admin-2' } });
    expect(auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'DELETE_ADMIN',
        details: expect.objectContaining({
          deletedAdminId: 'admin-2',
          deletedAdminEmail: 'state@example.com',
          softDeleted: false,
        }),
      }),
    }));
  });

  it('soft-deletes an admin with appointment history and revokes sessions and active appointments', async () => {
    const userModel = prisma.user as unknown as { findUnique: jest.Mock; delete: jest.Mock };
    userModel.findUnique.mockResolvedValue({
      role: 'STATE_ADMIN',
      email: 'board-admin@example.com',
      memberStatus: 'ACTIVE',
      _count: { appointments: 2 },
      alumniProfile: { id: 'alumni-1' },
      ambassadorProfile: null,
    });
    const transaction = {
      user: { update: jest.fn().mockResolvedValue({ id: 'admin-3', memberStatus: 'DELETED' }) },
      refreshSession: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      appointment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    (prisma as unknown as { $transaction: jest.Mock }).$transaction.mockImplementation(
      (callback: (client: typeof transaction) => Promise<unknown>) => callback(transaction),
    );

    await expect(service.deleteAdmin('admin-3', {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).resolves.toEqual({ success: true, message: 'Admin deleted successfully.' });

    expect(userModel.delete).not.toHaveBeenCalled();
    expect(transaction.user.update).toHaveBeenCalledWith({
      where: { id: 'admin-3' },
      data: { memberStatus: 'DELETED' },
    });
    expect(transaction.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'admin-3', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(transaction.appointment.updateMany).toHaveBeenCalledWith({
      where: { userId: 'admin-3', status: { in: ['ACTIVE', 'SUSPENDED'] } },
      data: { status: 'REVOKED' },
    });
    expect(auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'DELETE_ADMIN',
        details: expect.objectContaining({
          deletedAdminId: 'admin-3',
          deletedAdminEmail: 'board-admin@example.com',
          softDeleted: true,
        }),
      }),
    }));
  });

  it('falls back to soft-delete when user.delete hits a foreign key constraint', async () => {
    const userModel = prisma.user as unknown as { findUnique: jest.Mock; delete: jest.Mock };
    userModel.findUnique.mockResolvedValue({
      role: 'NATIONAL_ADMIN',
      email: 'national@example.com',
      memberStatus: 'ACTIVE',
      _count: { appointments: 0 },
      alumniProfile: null,
      ambassadorProfile: null,
    });
    userModel.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('FK violation', { code: 'P2003', clientVersion: '6.19.3' }),
    );
    const transaction = {
      user: { update: jest.fn().mockResolvedValue({ id: 'admin-4', memberStatus: 'DELETED' }) },
      refreshSession: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      appointment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    (prisma as unknown as { $transaction: jest.Mock }).$transaction.mockImplementation(
      (callback: (client: typeof transaction) => Promise<unknown>) => callback(transaction),
    );

    await expect(service.deleteAdmin('admin-4', {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).resolves.toEqual({ success: true, message: 'Admin deleted successfully.' });

    expect(transaction.user.update).toHaveBeenCalledWith({
      where: { id: 'admin-4' },
      data: { memberStatus: 'DELETED' },
    });
  });

  it('throws NotFoundException when deleting a missing or already deleted admin', async () => {
    const userModel = prisma.user as unknown as { findUnique: jest.Mock; delete: jest.Mock };
    userModel.findUnique.mockResolvedValue({
      role: 'STATE_ADMIN',
      email: 'deleted@example.com',
      memberStatus: 'DELETED',
      _count: { appointments: 1 },
      alumniProfile: null,
      ambassadorProfile: null,
    });

    await expect(service.deleteAdmin('admin-5', {
      sub: 'root-1',
      email: 'root@example.com',
      role: 'SUPER_ADMIN',
      sessionId: 'session-1',
    })).rejects.toBeInstanceOf(NotFoundException);

    expect(userModel.delete).not.toHaveBeenCalled();
  });
});
