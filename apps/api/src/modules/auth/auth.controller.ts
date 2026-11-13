import { Body, Controller, Get, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { CookieOptions, Response } from 'express';
import { AuthService } from './auth.service';
import {
  SignupDto,
  LoginDto,
  RequestWithdrawDto,
  TransferToCompoundingDto,
  UpdateWalletAddressDto,
} from './dto/auth.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

@Controller('api/auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  private resolveFrontendOrigin(req: any): string {
    const originHeader = req.headers?.origin;
    if (originHeader) {
      return String(originHeader).replace(/\/$/, '');
    }

    const configuredOrigin = (process.env.FRONTEND_ORIGIN || '')
      .split(',')
      .map((value: string) => value.trim())
      .filter(Boolean)[0];
    if (configuredOrigin) {
      return configuredOrigin.replace(/\/$/, '');
    }

    const forwardedProto = Array.isArray(req.headers?.['x-forwarded-proto'])
      ? req.headers['x-forwarded-proto'][0]
      : req.headers?.['x-forwarded-proto'] || req.protocol;
    const forwardedHost = Array.isArray(req.headers?.['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : req.headers?.['x-forwarded-host'] || req.get('host');

    if (forwardedProto && forwardedHost) {
      return `${forwardedProto}://${forwardedHost}`.replace(/\/$/, '');
    }

    return `${req.protocol}://${req.get('host')}`.replace(/\/$/, '');
  }

  private refreshCookieOptions(): CookieOptions {
    const isProd = process.env.NODE_ENV === 'production';
    const secure = process.env.COOKIE_SECURE
      ? process.env.COOKIE_SECURE === 'true'
      : isProd;
    const sameSite: 'lax' | 'none' = secure ? 'none' : 'lax';

    const options: CookieOptions = {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    };

    if (process.env.COOKIE_DOMAIN) {
      options.domain = process.env.COOKIE_DOMAIN;
    }

    return options;
  }

  @Post('signup')
  async signup(@Body() dto: SignupDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.signup(dto);
    res.cookie('refreshToken', result.refreshToken, this.refreshCookieOptions());
    const { refreshToken, ...response } = result;
    return response;
  }

  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto);
    res.cookie('refreshToken', result.refreshToken, this.refreshCookieOptions());
    const { refreshToken, ...response } = result;
    return response;
  }

  @Post('refresh')
  async refresh(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies['refreshToken'];
    if (!refreshToken) throw new UnauthorizedException('No refresh token');
    const result = await this.authService.refresh(refreshToken);
    res.cookie('refreshToken', result.refreshToken, this.refreshCookieOptions());
    const { refreshToken: _, ...response } = result;
    return response;
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(req.user.sub);
    const clearOptions = this.refreshCookieOptions();
    delete clearOptions.maxAge;
    res.clearCookie('refreshToken', clearOptions);
    return { message: 'Logged out' };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: any) {
    return this.authService.me(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/team')
  async team(@Req() req: any) {
    const origin = this.resolveFrontendOrigin(req);
    return this.authService.teamOverview(req.user.sub, origin);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/portfolio')
  async portfolio(@Req() req: any) {
    return this.authService.portfolio(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/transfer')
  async transfer(@Req() req: any, @Body() dto: TransferToCompoundingDto) {
    return this.authService.transferToCompounding(
      req.user.sub,
      dto.currency,
      Number(dto.amount),
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/withdraw')
  async withdraw(@Req() req: any, @Body() dto: RequestWithdrawDto) {
    return this.authService.requestWithdraw(
      req.user.sub,
      dto.currency,
      Number(dto.amount),
      dto.network,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/wallet')
  async updateWallet(@Req() req: any, @Body() dto: UpdateWalletAddressDto) {
    return this.authService.updateWalletAddress(req.user.sub, dto.walletAddress);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/statements')
  async statements(@Req() req: any) {
    return this.authService.statements(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/withdrawals')
  async withdrawalHistory(@Req() req: any) {
    return this.authService.withdrawalHistory(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/notifications')
  async notifications(@Req() req: any) {
    return this.authService.meNotifications(req.user.sub);
  }
}
