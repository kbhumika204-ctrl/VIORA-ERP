import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { RequireRoles } from '../../common/auth/decorators';
import type { RequestWithUser } from '../../common/auth/auth.types';
import { ReportExportQueryDto, ReportFilterQueryDto } from './dto/reports.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
@RequireRoles(
  'SUPER_ADMIN',
  'BRANCH_ADMIN',
  'ACCOUNTANT',
  'FACULTY',
  'COUNSELOR',
)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('overview')
  getOverview(
    @Req() req: RequestWithUser,
    @Query() query: ReportFilterQueryDto,
  ) {
    return this.reports.getOverview(req.user!, query);
  }

  @Get('export')
  async exportDirect(
    @Req() req: RequestWithUser,
    @Query() query: ReportExportQueryDto,
    @Res() res: Response,
  ) {
    const file = await this.reports.generateDirectExport(
      req.user!,
      query,
      req.ip,
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.buffer);
  }

  @Post('exports')
  createExportJob(
    @Req() req: RequestWithUser,
    @Query() query: ReportExportQueryDto,
  ) {
    return this.reports.createAsyncExportJob(req.user!, query, req.ip);
  }

  @Get('exports/:jobId')
  getExportJobStatus(
    @Req() req: RequestWithUser,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
  ) {
    return this.reports.getExportJobStatus(req.user!, jobId);
  }

  @Get('exports/:jobId/download')
  downloadExportJob(
    @Req() req: RequestWithUser,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
    @Res() res: Response,
  ) {
    const file = this.reports.getExportJobFile(req.user!, jobId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.buffer);
  }
}
