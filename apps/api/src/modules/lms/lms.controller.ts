import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/auth/decorators';
import { MAX_ASSIGNMENT_SUBMISSION_BYTES } from '../../common/storage/file-security.util';
import { MAX_ADMISSION_DOC_BYTES } from '../../common/storage/local-private-storage.adapter';
import {
  CreateBatchAssignmentDto,
  GradeSubmissionDto,
  UploadLmsMaterialDto,
  UpsertSyllabusProgressDto,
} from './dto/faculty-panel.dto';
import { LmsService, type UploadedLmsFile } from './lms.service';

@ApiTags('LMS & Faculty Panel')
@ApiBearerAuth()
@Controller('lms')
export class LmsController {
  constructor(private readonly lmsService: LmsService) {}

  @Get('batches/:batchId/syllabus')
  @RequirePermissions(PERMISSIONS.LMS_READ)
  @ApiOperation({ summary: 'Get batch syllabus & module completion progress' })
  getSyllabus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.lmsService.getSyllabusProgress(user, batchId);
  }

  @Put('batches/:batchId/syllabus')
  @RequirePermissions(PERMISSIONS.LMS_WRITE)
  @ApiOperation({ summary: 'Update module syllabus completion hours/status' })
  upsertSyllabus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: UpsertSyllabusProgressDto,
    @Req() req: Request,
  ) {
    return this.lmsService.upsertSyllabusProgress(user, batchId, dto, req.ip);
  }

  @Get('batches/:batchId/materials')
  @RequirePermissions(PERMISSIONS.LMS_READ)
  @ApiOperation({ summary: 'List LMS study materials, notes, and video lessons for a batch' })
  listMaterials(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.lmsService.listMaterials(user, batchId);
  }

  @Post('materials')
  @RequirePermissions(PERMISSIONS.LMS_WRITE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_ADMISSION_DOC_BYTES },
    }),
  )
  @ApiOperation({ summary: 'Upload LMS material or register video lesson' })
  uploadMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedLmsFile | undefined,
    @Body() dto: UploadLmsMaterialDto,
    @Req() req: Request,
  ) {
    return this.lmsService.uploadMaterial(user, dto, file, req.ip);
  }

  @Get('materials/:id/download')
  @RequirePermissions(PERMISSIONS.LMS_READ)
  @ApiOperation({ summary: 'Securely download LMS study material' })
  async downloadMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.lmsService.downloadMaterial(user, id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.originalName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }

  @Post('materials/:id/signed-url')
  @RequirePermissions(PERMISSIONS.LMS_READ)
  @ApiOperation({ summary: 'Generate short-lived HMAC signed URL for LMS material' })
  createMaterialSignedUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.lmsService.createMaterialSignedUrl(user, id);
  }

  @Public()
  @Get('signed-download')
  @ApiOperation({ summary: 'Download private object via short-lived HMAC signed URL' })
  async streamSignedDownload(
    @Query('token') token: string,
    @Res() res: Response,
  ) {
    const file = await this.lmsService.streamSignedDownload(token ?? '');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }

  @Get('batches/:batchId/assignments')
  @RequirePermissions(PERMISSIONS.LMS_READ)
  @ApiOperation({ summary: 'List assignments for a batch (includes own submissions for students)' })
  listAssignments(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.lmsService.listAssignments(user, batchId);
  }

  @Post('assignments')
  @RequirePermissions(PERMISSIONS.LMS_WRITE)
  @ApiOperation({ summary: 'Create a batch assignment' })
  createAssignment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBatchAssignmentDto,
    @Req() req: Request,
  ) {
    return this.lmsService.createAssignment(user, dto, req.ip);
  }

  @Get('assignments/:assignmentId/submissions')
  @RequirePermissions(PERMISSIONS.LMS_READ)
  @ApiOperation({ summary: 'List assignment submissions (students see only own submissions)' })
  listSubmissions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ) {
    return this.lmsService.listAssignmentSubmissions(user, assignmentId);
  }

  @Post('assignments/:assignmentId/submissions')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_ASSIGNMENT_SUBMISSION_BYTES },
    }),
  )
  @ApiOperation({
    summary:
      'Upload student assignment submission (max 10MB, magic-byte & antivirus verified)',
  })
  submitAssignment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @UploadedFile() file: UploadedLmsFile | undefined,
    @Body('notes') notes: string | undefined,
    @Req() req: Request,
  ) {
    return this.lmsService.submitAssignment(
      user,
      assignmentId,
      file,
      notes,
      req.ip,
    );
  }

  @Post('submissions/:submissionId/grade')
  @RequirePermissions(PERMISSIONS.LMS_WRITE)
  @ApiOperation({ summary: 'Grade student assignment submission with marks & feedback' })
  gradeSubmission(
    @CurrentUser() user: AuthenticatedUser,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: GradeSubmissionDto,
    @Req() req: Request,
  ) {
    return this.lmsService.gradeSubmission(user, submissionId, dto, req.ip);
  }

  @Post('submissions/:submissionId/signed-url')
  @RequirePermissions(PERMISSIONS.LMS_READ)
  @ApiOperation({ summary: 'Generate short-lived signed URL for assignment submission' })
  createSubmissionSignedUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
  ) {
    return this.lmsService.createSubmissionSignedUrl(user, submissionId);
  }
}
