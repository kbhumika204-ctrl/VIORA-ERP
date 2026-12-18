import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  CurrentUser,
  RequirePermissions,
  RequireRoles,
} from '../../common/auth/decorators';
import { BatchesService } from './batches.service';
import { CreateBatchDto } from './dto/create-batch.dto';
import {
  BulkEnrollStudentsDto,
  EnrollStudentDto,
  UpdateEnrollmentDto,
} from './dto/enrollment.dto';
import { ListBatchesQueryDto } from './dto/list-academics-query.dto';
import { UpdateBatchDto } from './dto/update-batch.dto';

@ApiTags('Academics - Batches')
@ApiBearerAuth()
@Controller('academics')
export class BatchesController {
  constructor(private readonly batchesService: BatchesService) {}

  @Get('summary')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiOperation({ summary: 'Get live academic & collection summary for dashboard cards' })
  summary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.batchesService.getDashboardSummary(user, branchId);
  }

  @Get('batches')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiOperation({ summary: 'List batches scoped to tenant and permitted branches' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListBatchesQueryDto,
  ) {
    return this.batchesService.list(user, query);
  }

  @Get('batches/my-students')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiOperation({
    summary:
      'List enrolled students with photo & parent details (scoped to faculty-assigned batches for FACULTY)',
  })
  listMyStudents(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.batchesService.listAssignedStudents(user, branchId);
  }

  @Get('batches/students/:studentUserId/photo')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiOperation({
    summary: 'Stream enrolled student profile photo (faculty/staff scoped)',
  })
  async streamStudentPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('studentUserId', ParseUUIDPipe) studentUserId: string,
    @Res() res: Response,
  ) {
    const file = await this.batchesService.getStudentPhoto(user, studentUserId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(file.buffer);
  }

  @Get('batches/open-for-student')
  @RequireRoles('STUDENT')
  @ApiOperation({
    summary: 'List open batches in student branch for self-enrollment',
  })
  listOpenForStudent(@CurrentUser() user: AuthenticatedUser) {
    return this.batchesService.listOpenBatchesForStudent(user);
  }

  @Get('batches/:id')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiOperation({ summary: 'Get batch details, schedule, and enrolled students' })
  getOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.batchesService.getOne(user, id);
  }

  @Post('batches')
  @RequirePermissions(PERMISSIONS.ACADEMICS_WRITE)
  @ApiOperation({ summary: 'Create a batch and assign course, faculty, timing, and capacity' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBatchDto,
    @Req() req: Request,
  ) {
    return this.batchesService.create(user, dto, req.ip);
  }

  @Patch('batches/:id')
  @RequirePermissions(PERMISSIONS.ACADEMICS_WRITE)
  @ApiOperation({ summary: 'Update batch schedule, faculty assignment, capacity, or status' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBatchDto,
    @Req() req: Request,
  ) {
    return this.batchesService.update(user, id, dto, req.ip);
  }

  @Post('batches/:id/enrollments')
  @RequirePermissions(PERMISSIONS.ACADEMICS_WRITE)
  @ApiOperation({ summary: 'Enroll a student into a batch (respecting capacity and duplicates)' })
  enrollStudent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnrollStudentDto,
    @Req() req: Request,
  ) {
    return this.batchesService.enrollStudent(user, id, dto, req.ip);
  }

  @Post('batches/:id/enrollments/bulk')
  @RequirePermissions(PERMISSIONS.ACADEMICS_WRITE)
  @ApiOperation({ summary: 'Bulk enroll multiple branch students into a batch' })
  bulkEnrollStudents(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BulkEnrollStudentsDto,
    @Req() req: Request,
  ) {
    return this.batchesService.bulkEnrollStudents(user, id, dto, req.ip);
  }

  @Post('batches/:id/self-enroll')
  @RequireRoles('STUDENT')
  @ApiOperation({
    summary: 'Allow an active student to self-enroll into an open batch in their branch',
  })
  selfEnroll(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.batchesService.selfEnrollStudent(user, id, req.ip);
  }

  @Patch('batches/:id/enrollments/:enrollmentId')
  @RequirePermissions(PERMISSIONS.ACADEMICS_WRITE)
  @ApiOperation({ summary: 'Update batch enrollment status or recorded fee paid' })
  updateEnrollment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('enrollmentId', ParseUUIDPipe) enrollmentId: string,
    @Body() dto: UpdateEnrollmentDto,
    @Req() req: Request,
  ) {
    return this.batchesService.updateEnrollment(user, id, enrollmentId, dto, req.ip);
  }
}
