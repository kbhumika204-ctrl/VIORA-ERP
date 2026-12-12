import {
  Body,
  Controller,
  Get,
  Patch,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import {
  StudentPortalService,
  UpdateStudentProfileDto,
} from './student-portal.service';

@ApiTags('Student Portal')
@ApiBearerAuth()
@Controller('student-portal')
export class StudentPortalController {
  constructor(private readonly portalService: StudentPortalService) {}

  @Get('dashboard')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiOperation({
    summary:
      'Get student-scoped dashboard (profile, enrolled courses, attendance, fees, receipts, marks & certificates)',
  })
  getDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.portalService.getStudentDashboard(user);
  }

  @Patch('profile')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiOperation({
    summary:
      'Update student profile photo, phone, father name, mother name, and parent phone',
  })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStudentProfileDto,
    @UploadedFile()
    photo?: {
      buffer: Buffer;
      mimetype: string;
      originalname: string;
      size: number;
    },
    @Req() req?: Request,
  ) {
    return this.portalService.updateProfile(user, dto, photo, req?.ip);
  }

  @Get('profile/photo')
  @RequirePermissions(PERMISSIONS.ACADEMICS_READ)
  @ApiOperation({ summary: 'Stream authenticated student profile photo' })
  async getMyPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const file = await this.portalService.getMyPhoto(user);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(file.buffer);
  }
}
