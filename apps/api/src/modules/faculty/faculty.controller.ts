import {
  Body,
  Controller,
  Delete,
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
import { AssignFacultyBranchDto } from './dto/assign-faculty-branch.dto';
import { CreateFacultyDto } from './dto/create-faculty.dto';
import { ListFacultyQueryDto } from './dto/list-faculty-query.dto';
import { UpdateFacultyDto } from './dto/update-faculty.dto';
import { FacultyService } from './faculty.service';

@ApiTags('Faculty')
@ApiBearerAuth()
@Controller('faculty')
export class FacultyController {
  constructor(private readonly facultyService: FacultyService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.FACULTY_READ)
  @ApiOperation({ summary: 'List faculty profiles visible in tenant/branch scope' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListFacultyQueryDto,
  ) {
    return this.facultyService.list(user, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.FACULTY_READ)
  @ApiOperation({ summary: 'Get faculty profile with branch assignments and batches' })
  getOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.facultyService.getOne(user, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.FACULTY_WRITE)
  @ApiOperation({ summary: 'Create a faculty profile (optionally provisioning faculty user account)' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFacultyDto,
    @Req() req: Request,
  ) {
    return this.facultyService.create(user, dto, req.ip);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.FACULTY_WRITE)
  @ApiOperation({ summary: 'Update faculty profile details, status, or multi-branch approval' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFacultyDto,
    @Req() req: Request,
  ) {
    return this.facultyService.update(user, id, dto, req.ip);
  }

  @Post(':id/branches')
  @RequirePermissions(PERMISSIONS.FACULTY_WRITE)
  @ApiOperation({ summary: 'Assign an approved multi-branch faculty member to another branch (Super Admin)' })
  assignBranch(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignFacultyBranchDto,
    @Req() req: Request,
  ) {
    return this.facultyService.assignBranch(user, id, dto, req.ip);
  }

  @Delete(':id/branches/:branchId')
  @RequirePermissions(PERMISSIONS.FACULTY_WRITE)
  @ApiOperation({ summary: 'Remove a secondary branch assignment from faculty (Super Admin)' })
  removeBranch(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Req() req: Request,
  ) {
    return this.facultyService.removeBranch(user, id, branchId, req.ip);
  }
}
