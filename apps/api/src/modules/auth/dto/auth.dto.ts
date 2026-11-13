import { IsDateString, IsEmail, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';

export class SignupDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @Matches(/^\+?[0-9\-\s()]{7,20}$/)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  inviteCode?: string;
}

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}

export class RefreshDto {
  @IsString()
  @MinLength(16)
  refreshToken: string;
}

export class TransferToCompoundingDto {
  @IsString()
  currency: string;

  @IsNumber()
  @Min(0.00000001)
  amount: number;
}

export class RequestWithdrawDto {
  @IsString()
  currency: string;

  @IsNumber()
  @Min(0.00000001)
  amount: number;

  @IsString()
  @MaxLength(40)
  network: string;
}

export class UpdateWalletAddressDto {
  @IsString()
  @MaxLength(80)
  walletAddress: string;
}
