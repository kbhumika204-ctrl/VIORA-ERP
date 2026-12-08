import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

export class ListNotificationsQueryDto {
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  unreadOnly?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;
}

export class ListDeliveriesQueryDto {
  @IsOptional()
  @IsIn(['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP'])
  channel?: 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP';

  @IsOptional()
  @IsIn([
    'QUEUED',
    'PROCESSING',
    'SENT',
    'FAILED',
    'SKIPPED_NO_CONSENT',
    'DISABLED_CHANNEL',
  ])
  status?:
    | 'QUEUED'
    | 'PROCESSING'
    | 'SENT'
    | 'FAILED'
    | 'SKIPPED_NO_CONSENT'
    | 'DISABLED_CHANNEL';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;
}

export class UpdateNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailConsentGranted?: boolean;

  @IsOptional()
  @IsBoolean()
  followUpReminders?: boolean;

  @IsOptional()
  @IsBoolean()
  feeDueReminders?: boolean;

  @IsOptional()
  @IsBoolean()
  assignmentAlerts?: boolean;

  @IsOptional()
  @IsBoolean()
  testAlerts?: boolean;

  @IsOptional()
  @IsBoolean()
  certificateAlerts?: boolean;
}
