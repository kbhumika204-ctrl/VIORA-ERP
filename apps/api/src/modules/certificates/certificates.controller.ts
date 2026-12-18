import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PERMISSIONS } from '@erp/shared';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/auth/decorators';
import {
  BulkIssueCertificatesDto,
  CertificatesService,
  IssueCertificateDto,
  RevokeCertificateDto,
  UpsertCertificateTemplateDto,
} from './certificates.service';

@ApiTags('Certificates')
@ApiBearerAuth()
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Public()
  @Get('verify/:codeOrToken')
  @ApiOperation({
    summary:
      'Public QR verification by certificate number or verification token (masked PII)',
  })
  verifyPublic(@Param('codeOrToken') codeOrToken: string) {
    return this.certificatesService.verifyPublicCertificate(codeOrToken);
  }

  @Get('templates')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ)
  @ApiOperation({
    summary: 'List center certificate formats & signature templates',
  })
  listTemplates(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.certificatesService.listTemplates(user, branchId);
  }

  @Post('templates')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_WRITE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'templateFile', maxCount: 1 },
        { name: 'signatureFile', maxCount: 1 },
      ],
      { limits: { fileSize: 5 * 1024 * 1024 } },
    ),
  )
  @ApiOperation({
    summary:
      'Upload or update center certificate format image and/or authorized signature',
  })
  upsertTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertCertificateTemplateDto,
    @UploadedFiles()
    files: {
      templateFile?: Array<{
        buffer: Buffer;
        mimetype: string;
        originalname: string;
        size: number;
      }>;
      signatureFile?: Array<{
        buffer: Buffer;
        mimetype: string;
        originalname: string;
        size: number;
      }>;
    },
    @Req() req: Request,
  ) {
    return this.certificatesService.upsertTemplate(
      user,
      dto,
      files ?? {},
      req.ip,
    );
  }

  @Delete('templates/:id')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_WRITE)
  @ApiOperation({ summary: 'Delete a center certificate template' })
  deleteTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.certificatesService.deleteTemplate(user, id, req.ip);
  }

  @Get('templates/:id/asset/:kind')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ)
  @ApiOperation({
    summary: 'Stream center certificate template or signature image',
  })
  async streamTemplateAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Res() res: Response,
  ) {
    if (kind !== 'template' && kind !== 'signature') {
      throw new BadRequestException('Asset kind must be template or signature');
    }
    const asset = await this.certificatesService.getTemplateAsset(user, id, kind);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(asset.buffer);
  }

  @Get('my')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ_OWN)
  @ApiOperation({ summary: 'List issued certificates for logged-in student' })
  listMyCertificates(@CurrentUser() user: AuthenticatedUser) {
    return this.certificatesService.listCertificates(user);
  }

  @Get('my/:id/pdf')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ_OWN)
  @ApiOperation({ summary: 'Download PDF certificate for logged-in student' })
  async downloadMyCertificatePdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.certificatesService.getCertificatePdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }

  @Get('my/:id/asset/:kind')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ_OWN)
  @ApiOperation({
    summary: 'Stream template or signature image for student certificate preview',
  })
  async streamMyCertificateAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Res() res: Response,
  ) {
    if (kind !== 'template' && kind !== 'signature') {
      throw new BadRequestException('Asset kind must be template or signature');
    }
    const asset = await this.certificatesService.getCertificateAsset(
      user,
      id,
      kind,
    );
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(asset.buffer);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ)
  @ApiOperation({ summary: 'List issued certificates (staff)' })
  listAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.certificatesService.listCertificates(user, branchId);
  }

  @Post('bulk')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_WRITE)
  @ApiOperation({
    summary: 'Bulk-issue completion certificates for multiple enrolled students in a batch',
  })
  bulkIssue(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkIssueCertificatesDto,
    @Req() req: Request,
  ) {
    return this.certificatesService.bulkIssueCertificates(user, dto, req.ip);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CERTIFICATES_WRITE)
  @ApiOperation({
    summary: 'Issue or submit completion certificate for approval',
  })
  issue(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: IssueCertificateDto,
    @Req() req: Request,
  ) {
    return this.certificatesService.issueCertificate(user, dto, req.ip);
  }

  @Post(':id/approve')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_WRITE)
  @ApiOperation({ summary: 'Approve a pending certificate' })
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.certificatesService.approveCertificate(user, id, req.ip);
  }

  @Post(':id/revoke')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_WRITE)
  @ApiOperation({ summary: 'Revoke an issued certificate with reason' })
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RevokeCertificateDto,
    @Req() req: Request,
  ) {
    return this.certificatesService.revokeCertificate(user, id, dto, req.ip);
  }

  @Get(':id/asset/:kind')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ)
  @ApiOperation({
    summary: 'Stream template or signature image for issued certificate preview (staff)',
  })
  async streamCertificateAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Res() res: Response,
  ) {
    if (kind !== 'template' && kind !== 'signature') {
      throw new BadRequestException('Asset kind must be template or signature');
    }
    const asset = await this.certificatesService.getCertificateAsset(
      user,
      id,
      kind,
    );
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(asset.buffer);
  }

  @Get(':id/pdf')
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ)
  @ApiOperation({ summary: 'Download PDF certificate (staff)' })
  async downloadPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.certificatesService.getCertificatePdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }
}
