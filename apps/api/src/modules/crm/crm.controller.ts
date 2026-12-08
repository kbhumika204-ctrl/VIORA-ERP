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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { CrmService } from './crm.service';
import { CreateInquiryDto } from './dto/create-inquiry.dto';
import { ListInquiriesQueryDto } from './dto/list-inquiries-query.dto';
import { LogFollowUpDto } from './dto/log-follow-up.dto';
import { UpdateInquiryDto } from './dto/update-inquiry.dto';

@ApiTags('CRM & Inquiries')
@ApiBearerAuth()
@Controller('crm')
export class CrmController {
  constructor(private readonly crmService: CrmService) {}

  @Get('dashboard')
  @RequirePermissions(PERMISSIONS.CRM_READ)
  @ApiOperation({ summary: 'Get live CRM funnel, due follow-ups, and counselor performance' })
  getDashboard(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.crmService.getDashboard(user, branchId);
  }

  @Get('counselors')
  @RequirePermissions(PERMISSIONS.CRM_READ)
  @ApiOperation({ summary: 'List active counselors/managers assignable to inquiries in branch scope' })
  listCounselors(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.crmService.listCounselors(user, branchId);
  }

  @Get('inquiries')
  @RequirePermissions(PERMISSIONS.CRM_READ)
  @ApiOperation({ summary: 'Search and filter branch inquiries by pipeline stage or follow-up bucket' })
  listInquiries(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListInquiriesQueryDto,
  ) {
    return this.crmService.listInquiries(user, query);
  }

  @Get('inquiries/:id')
  @RequirePermissions(PERMISSIONS.CRM_READ)
  @ApiOperation({ summary: 'Get inquiry details and complete follow-up timeline' })
  getInquiry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.crmService.getInquiry(user, id);
  }

  @Post('inquiries')
  @RequirePermissions(PERMISSIONS.CRM_WRITE)
  @ApiOperation({ summary: 'Add new inquiry (enforcing duplicate phone check within branch)' })
  createInquiry(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateInquiryDto,
    @Req() req: Request,
  ) {
    return this.crmService.createInquiry(user, dto, req.ip);
  }

  @Patch('inquiries/:id')
  @RequirePermissions(PERMISSIONS.CRM_WRITE)
  @ApiOperation({ summary: 'Update inquiry stage, counselor assignment, or notes' })
  updateInquiry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInquiryDto,
    @Req() req: Request,
  ) {
    return this.crmService.updateInquiry(user, id, dto, req.ip);
  }

  @Post('inquiries/:id/follow-ups')
  @RequirePermissions(PERMISSIONS.CRM_WRITE)
  @ApiOperation({ summary: 'Log follow-up note/outcome, update pipeline stage, and schedule reminder' })
  logFollowUp(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LogFollowUpDto,
    @Req() req: Request,
  ) {
    return this.crmService.logFollowUp(user, id, dto, req.ip);
  }
}
