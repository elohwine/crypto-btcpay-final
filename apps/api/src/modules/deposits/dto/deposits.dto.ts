import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class CreateDepositDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  currency?: string;

  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  amount: number;

  /**
   * The user's own wallet when paying with a linked browser wallet (TronLink).
   * Optional: users paying from an exchange or any other wallet leave it empty.
   * Accepted under the legacy name `walletAddress` as well.
   */
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(128)
  senderAddress?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(128)
  walletAddress?: string;

  @IsOptional()
  @IsBoolean()
  payWithLinkedWallet?: boolean;

  /** binance | okx | mexc | wallet | tron | browser */
  @IsOptional()
  @IsString()
  @IsIn(['binance', 'okx', 'mexc', 'wallet', 'tron', 'browser'])
  @MaxLength(20)
  payFrom?: string;

  @IsOptional()
  @IsString()
  @IsIn(['TRC20', 'BEP20', 'ERC20'])
  @MaxLength(20)
  network?: string;
}

export class DirectDepositDto {
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  txHash: string;

  /** Deposit the user is paying for; when omitted we pick the best match. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  depositId?: string;

  @IsOptional()
  @IsString()
  @IsIn(['TRC20', 'BEP20', 'ERC20'])
  @MaxLength(20)
  network?: string;

  // Legacy fields still accepted but no longer trusted for verification.
  @IsOptional()
  @IsString()
  @MaxLength(128)
  contract?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  toAddress?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  amount?: number;
}
