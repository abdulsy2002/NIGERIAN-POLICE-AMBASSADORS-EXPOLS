import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { BoardManagementGuard } from './board-management.guard';
import { BoardManagementService } from './board-management.service';

@ApiTags('board-management')
@ApiBearerAuth()
@UseGuards(BoardManagementGuard)
@Controller('admin/board-management')
export class BoardManagementController {
  constructor(private readonly boardManagement: BoardManagementService) {}

  @Get()
  getCatalog(@Req() request: AuthenticatedRequest) {
    return this.boardManagement.getCatalog(request.user);
  }

  @Get('members')
  searchEligibleMembers(@Query('search') search: string, @Req() request: AuthenticatedRequest) {
    return this.boardManagement.searchEligibleUsers(search, request.user);
  }

  @Post('offices')
  createOffice(
    @Body() body: { name: string; code: string; category: string; description?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardManagement.createOffice(body, request.user);
  }

  @Put('offices/:id')
  updateOffice(
    @Param('id') id: string,
    @Body() body: { name?: string; code?: string; category?: string; description?: string | null },
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardManagement.updateOffice(id, body, request.user);
  }

  @Delete('offices/:id')
  deleteOffice(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.boardManagement.deleteOffice(id, request.user);
  }

  @Post('roles')
  createRole(
    @Body() body: { name: string; code: string; description?: string; permissionNames: string[] },
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardManagement.createRole(body, request.user);
  }

  @Put('roles/:id')
  updateRole(
    @Param('id') id: string,
    @Body() body: { name?: string; code?: string; description?: string | null; permissionNames?: string[] },
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardManagement.updateRole(id, body, request.user);
  }

  @Delete('roles/:id')
  deleteRole(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.boardManagement.deleteRole(id, request.user);
  }

  @Post('appointments')
  createAppointment(
    @Body() body: {
      userId: string;
      officeId: string;
      roleId: string;
      startDate: string;
      endDate?: string;
      scopeType: string;
      stateBaseCode?: string;
    },
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardManagement.createAppointment(body, request.user);
  }

  @Patch('appointments/:id/status')
  updateAppointmentStatus(
    @Param('id') id: string,
    @Body() body: { status: string },
    @Req() request: AuthenticatedRequest,
  ) {
    return this.boardManagement.updateAppointmentStatus(id, body.status, request.user);
  }
}
