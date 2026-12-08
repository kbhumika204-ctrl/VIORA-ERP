import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { StudentPortalService } from './student-portal.service';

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
}
