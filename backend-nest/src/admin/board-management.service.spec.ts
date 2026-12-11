import { BadRequestException, ConflictException } from '@nestjs/common';
import { BoardManagementService } from './board-management.service';

describe('BoardManagementService', () => {
  const prisma = {
    office: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(), findMany: jest.fn() },
    role: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(), findMany: jest.fn() },
    permission: { findMany: jest.fn() },
    appointment: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    auditLog: { create: jest.fn() },
  } as any;
  const actor = {
    sub: 'admin-1',
    email: 'admin@example.com',
    role: 'SUPER_ADMIN',
    sessionId: 'session-1',
  };
  let service: BoardManagementService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new BoardManagementService(prisma);
    prisma.auditLog.create.mockResolvedValue({ id: 'audit-1' });
  });

  it('creates an audited chapter appointment for an active, approved member', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'member-1',
      role: 'ALUMNI',
      memberStatus: 'ACTIVE',
      isApproved: true,
    });
    prisma.office.findUnique.mockResolvedValue({ id: 'office-1' });
    prisma.role.findUnique.mockResolvedValue({ id: 'role-1' });
    prisma.appointment.findFirst.mockResolvedValue(null);
    prisma.appointment.create.mockResolvedValue({ id: 'appointment-1' });

    await expect(service.createAppointment({
      userId: 'member-1',
      officeId: 'office-1',
      roleId: 'role-1',
      startDate: '2026-11-12',
      endDate: '2027-11-12',
      scopeType: 'CHAPTER',
      stateBaseCode: 'KNC',
    }, actor)).resolves.toEqual({ success: true, data: { id: 'appointment-1' } });

    expect(prisma.appointment.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        userId: 'member-1',
        scopeType: 'CHAPTER',
        stateBaseCode: 'KNC',
        createdById: 'admin-1',
      }),
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'CREATE_BOARD_APPOINTMENT',
        actorId: 'admin-1',
      }),
    }));
  });

  it('rejects invalid chapter codes before making database changes', async () => {
    await expect(service.createAppointment({
      userId: 'member-1',
      officeId: 'office-1',
      roleId: 'role-1',
      startDate: '2026-11-12',
      scopeType: 'CHAPTER',
      stateBaseCode: 'NAT',
    }, actor)).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.appointment.create).not.toHaveBeenCalled();
  });

  it('limits chapter administrators to their own chapter and chapter-scoped appointments', async () => {
    const chapterAdmin = { ...actor, role: 'STATE_ADMIN', stateBaseCode: 'KNC' };

    await expect(service.createAppointment({
      userId: 'member-1',
      officeId: 'office-1',
      roleId: 'role-1',
      startDate: '2026-11-12',
      scopeType: 'NATIONAL',
    }, chapterAdmin)).rejects.toThrow('You can only manage appointments in your assigned chapter');

    await expect(service.createOffice({
      name: 'Local Office',
      code: 'LOCAL',
      category: 'EXECUTIVE',
    }, chapterAdmin)).rejects.toThrow('Only a Super Administrator can change offices or access roles');

    expect(prisma.appointment.create).not.toHaveBeenCalled();
    expect(prisma.office.create).not.toHaveBeenCalled();
  });

  it('restricts chapter member search to the administrator assigned base', async () => {
    prisma.user.findMany.mockResolvedValue([]);

    await service.searchEligibleUsers('Member', { ...actor, role: 'STATE_ADMIN', stateBaseCode: 'KNC' });

    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ stateBaseCode: 'KNC' }),
    }));
  });

  it('prevents a chapter administrator from changing a national appointment', async () => {
    prisma.appointment.findUnique.mockResolvedValue({
      id: 'appointment-1',
      userId: 'member-1',
      officeId: 'office-1',
      scopeType: 'NATIONAL',
      stateBaseCode: null,
      status: 'ACTIVE',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: null,
      user: { id: 'member-1', memberStatus: 'ACTIVE' },
    });

    await expect(service.updateAppointmentStatus(
      'appointment-1',
      'SUSPENDED',
      { ...actor, role: 'STATE_ADMIN', stateBaseCode: 'KNC' },
    )).rejects.toThrow('You can only manage appointments in your assigned chapter');

    expect(prisma.appointment.update).not.toHaveBeenCalled();
  });

  it('rejects an overlapping active appointment', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'member-1',
      role: 'AMBASSADOR',
      memberStatus: 'ACTIVE',
      isApproved: true,
    });
    prisma.office.findUnique.mockResolvedValue({ id: 'office-1' });
    prisma.role.findUnique.mockResolvedValue({ id: 'role-1' });
    prisma.appointment.findFirst.mockResolvedValue({ id: 'existing-appointment' });

    await expect(service.createAppointment({
      userId: 'member-1',
      officeId: 'office-1',
      roleId: 'role-1',
      startDate: '2026-11-12',
      scopeType: 'NATIONAL',
    }, actor)).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.appointment.create).not.toHaveBeenCalled();
  });
});
