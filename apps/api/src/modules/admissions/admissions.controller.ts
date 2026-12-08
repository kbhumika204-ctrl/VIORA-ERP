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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { MAX_ADMISSION_DOC_BYTES } from '../../common/storage/local-private-storage.adapter';
import {
  AdmissionsService,
  type UploadedAdmissionFile,
} from './admissions.service';
import {
  PayInstallmentDto,
  UpdateAdmissionStatusDto,
  UploadAdmissionDocumentDto,
} from './dto/admission-actions.dto';
import { CreateAdmissionDto } from './dto/create-admission.dto';
import { ListAdmissionsQueryDto } from './dto/list-admissions-query.dto';

@ApiTags('Admissions')
@ApiBearerAuth()
@Controller('admissions')
export class AdmissionsController {
  constructor(private readonly admissionsService: AdmissionsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ADMISSIONS_READ)
  @ApiOperation({ summary: 'List admissions with fee plans and filters' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListAdmissionsQueryDto,
  ) {
    return this.admissionsService.list(user, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ADMISSIONS_READ)
  @ApiOperation({ summary: 'Get full admission details, fee installments, and documents' })
  getOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.admissionsService.getOne(user, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ADMISSIONS_WRITE)
  @ApiOperation({ summary: 'Create direct admission or convert inquiry with batch enrollment & installment schedule' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAdmissionDto,
    @Req() req: Request,
  ) {
    return this.admissionsService.create(user, dto, req.ip);
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.ADMISSIONS_WRITE)
  @ApiOperation({ summary: 'Update admission status (CONFIRMED, PENDING_DOCUMENTS, CANCELLED)' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdmissionStatusDto,
    @Req() req: Request,
  ) {
    return this.admissionsService.updateStatus(user, id, dto, req.ip);
  }

  @Post(':id/installments/:installmentId/pay')
  @RequirePermissions(PERMISSIONS.ADMISSIONS_WRITE)
  @ApiOperation({ summary: 'Record installment payment and sync batch enrollment collection' })
  payInstallment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
    @Body() dto: PayInstallmentDto,
    @Req() req: Request,
  ) {
    return this.admissionsService.payInstallment(
      user,
      id,
      installmentId,
      dto,
      req.ip,
    );
  }

  @Post(':id/documents')
  @RequirePermissions(PERMISSIONS.ADMISSIONS_WRITE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_ADMISSION_DOC_BYTES },
    }),
  )
  @ApiOperation({ summary: 'Upload private admission document (PDF, PNG, JPG, WEBP up to 5MB)' })
  uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedAdmissionFile | undefined,
    @Body() dto: UploadAdmissionDocumentDto,
    @Req() req: Request,
  ) {
    return this.admissionsService.uploadDocument(
      user,
      id,
      file,
      dto.documentType,
      req.ip,
    );
  }

  @Get(':id/documents/:docId/download')
  @RequirePermissions(PERMISSIONS.ADMISSIONS_READ)
  @ApiOperation({ summary: 'Securely download private admission document with authorization checks' })
  async downloadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Res() res: Response,
  ) {
    const file = await this.admissionsService.downloadDocument(user, id, docId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.originalName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }
}
