import { ConflictException, InternalServerErrorException, Logger } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma.service';
import { AdminService } from './admin.service';

describe('AdminService audit logging', () => {
  const auditLog = { create: jest.fn() };
  const prisma = {
    auditLog,
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
    },
    refreshSession: { updateMany: jest.fn() },
    $transaction: jest.fn(),
    reunionRegistration: { groupBy: jest.fn() },
    contactMessage: { groupBy: jest.fn() },
    profileUpdateRequest: { findMany: jest.fn(), findUnique: jest.fn() },
    alumniProfile: { findFirst: jest.fn(), count: jest.fn(), update: jest.fn() },
    ambassadorProfile: { findFirst: jest.fn(), count: jest.fn(), update: jest.fn() },
    broadcast: { findMany: jest.fn(), create: jest.fn() },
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
    const userModel = prisma.user as unknown as { groupBy: jest.Mock; findMany: jest.Mock };
    const reunionModel = prisma.reunionRegistration as unknown as { groupBy: jest.Mock };
    const contactModel = prisma.contactMessage as unknown as { groupBy: jest.Mock };
    userModel.groupBy.mockResolvedValue([
      { role: 'ALUMNI', stateBaseCode: 'KNC', stateBaseName: 'Kano Base', _count: { _all: 3 } },
      { role: 'AMBASSADOR', stateBaseCode: 'KNC', stateBaseName: 'Kano Base', _count: { _all: 2 } },
    ]);
    reunionModel.groupBy.mockResolvedValue([{ stateBaseCode: 'KNC', _count: { _all: 4 } }]);
    contactModel.groupBy.mockResolvedValue([{ stateBaseCode: 'KNC', _count: { _all: 5 } }]);

    await expect(service.getSummary({
      sub: 'admin-1',
      email: 'admin@example.com',
      role: 'STATE_ADMIN',
      sessionId: 'session-1',
      stateBaseCode: 'KNC',
    })).resolves.toEqual({
      alumni: 3,
      ambassadors: 2,
      reunions: 4,
      messages: 5,
      bases: [{ code: 'KNC', name: 'Kano Base', alumni: 3, ambassadors: 2 }],
    });
    expect(userModel.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      where: { role: { in: ['ALUMNI', 'AMBASSADOR'] }, memberStatus: 'ACTIVE', stateBaseCode: 'KNC' },
    }));
    expect(userModel.findMany).not.toHaveBeenCalled();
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
});
