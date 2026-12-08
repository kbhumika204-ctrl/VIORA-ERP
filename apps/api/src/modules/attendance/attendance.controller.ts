import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AttendanceService } from './attendance.service';
import {
  AttendanceDecisionDto,
  ListAttendanceQueryDto,
  RequestAttendanceCorrectionDto,
  SubmitAttendanceSessionDto,
} from './dto/attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('batches')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'List batches accessible to faculty (assigned only) or admin' })
  listBatches(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.attendanceService.listAssignedBatches(user, branchId);
  }

  @Get('batches/:batchId/students')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'List enrolled students for a batch (excludes all fee data)' })
  getBatchRoster(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.attendanceService.getBatchRoster(user, batchId);
  }

  @Post('sessions')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_WRITE)
  @ApiOperation({ summary: 'Mark or re-submit batch attendance session (backdated faculty sessions require approval)' })
  submitSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitAttendanceSessionDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.submitSession(user, dto, req.ip);
  }

  @Get('sessions')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'List attendance sessions filtered by branch, batch, month, or date' })
  listSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListAttendanceQueryDto,
  ) {
    return this.attendanceService.listSessions(user, query);
  }

  @Post('sessions/:id/decision')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_WRITE)
  @ApiOperation({ summary: 'Approve or reject backdated attendance session (Super Admin / Branch Manager only)' })
  decideSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AttendanceDecisionDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.decideSession(user, id, dto, req.ip);
  }

  @Get('corrections')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'List attendance correction requests' })
  listCorrections(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.attendanceService.listCorrections(user, branchId);
  }

  @Post('corrections')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_WRITE)
  @ApiOperation({ summary: 'Submit attendance correction request with reason' })
  requestCorrection(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestAttendanceCorrectionDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.requestCorrection(user, dto, req.ip);
  }

  @Post('corrections/:id/decision')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_WRITE)
  @ApiOperation({ summary: 'Approve or reject attendance correction request (Super Admin / Branch Manager only)' })
  decideCorrection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AttendanceDecisionDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.decideCorrection(user, id, dto, req.ip);
  }

  @Get('reports')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'Get Present/Absent/Leave totals, monthly summary, batch absenteeism & student percentages' })
  getReports(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListAttendanceQueryDto,
  ) {
    return this.attendanceService.getReports(user, query);
  }

  @Get('my-attendance')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ_OWN)
  @ApiOperation({ summary: 'Student self-service attendance history and percentage' })
  getMyAttendance(@CurrentUser() user: AuthenticatedUser) {
    return this.attendanceService.getMyAttendance(user);
  }
}
