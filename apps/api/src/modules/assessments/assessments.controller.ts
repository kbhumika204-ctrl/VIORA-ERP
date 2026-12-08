import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import {
  CreateBatchTestDto,
  RecordTestMarksDto,
  SubmitMcqTestDto,
} from '../lms/dto/faculty-panel.dto';
import { AssessmentsService } from './assessments.service';

@ApiTags('Assessments & Tests')
@ApiBearerAuth()
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Get('batches/:batchId/tests')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_READ)
  @ApiOperation({ summary: 'List tests, MCQ questions (without answer key for students), and marks' })
  listTests(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.assessmentsService.listTests(user, batchId);
  }

  @Post('tests')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_WRITE)
  @ApiOperation({ summary: 'Create a written/practical or MCQ batch test' })
  createTest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBatchTestDto,
    @Req() req: Request,
  ) {
    return this.assessmentsService.createTest(user, dto, req.ip);
  }

  @Post('tests/:testId/submit-mcq')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_READ)
  @ApiOperation({ summary: 'Submit enrolled student answers for auto-graded MCQ test' })
  submitMcq(
    @CurrentUser() user: AuthenticatedUser,
    @Param('testId', ParseUUIDPipe) testId: string,
    @Body() dto: SubmitMcqTestDto,
    @Req() req: Request,
  ) {
    return this.assessmentsService.submitMcqTest(user, testId, dto, req.ip);
  }

  @Post('tests/:testId/marks')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_WRITE)
  @ApiOperation({ summary: 'Enter or update marks for enrolled students' })
  recordMarks(
    @CurrentUser() user: AuthenticatedUser,
    @Param('testId', ParseUUIDPipe) testId: string,
    @Body() dto: RecordTestMarksDto,
    @Req() req: Request,
  ) {
    return this.assessmentsService.recordMarks(user, testId, dto, req.ip);
  }
}
