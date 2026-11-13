import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class AdminPageDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  userId?: string;
}

export class AdminDepositsDto extends AdminPageDto {
  @IsOptional()
  @IsIn(['PENDING', 'PAID', 'CONFIRMED', 'FAILED', 'EXPIRED', 'PENDING_REVIEW'])
  status?: 'PENDING' | 'PAID' | 'CONFIRMED' | 'FAILED' | 'EXPIRED' | 'PENDING_REVIEW';
}

export class AdminWithdrawalsDto extends AdminPageDto {
  @IsOptional()
  @IsIn(['PENDING', 'APPROVED', 'REJECTED'])
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export class AdminNoteDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  note: string;
}

export class AdminVerifyDepositDto extends AdminNoteDto {
  @IsString()
  @Matches(/^(0x)?[0-9a-fA-F]{64}$/)
  txHash: string;
}

export class AdminRejectDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason: string;
}

export class AdminAnnouncementDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  message: string;
}
