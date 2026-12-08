import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PERMISSIONS } from '@erp/shared';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/auth/decorators';
import {
  CertificatesService,
  IssueCertificateDto,
  RevokeCertificateDto,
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

  @Get()
  @RequirePermissions(PERMISSIONS.CERTIFICATES_READ)
  @ApiOperation({ summary: 'List issued certificates (staff)' })
  listAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.certificatesService.listCertificates(user, branchId);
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
