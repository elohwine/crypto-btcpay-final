import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminService } from './admin.service';
import { AdminAnnouncementDto, AdminDepositsDto, AdminNoteDto, AdminPageDto, AdminVerifyDepositDto, AdminWithdrawalsDto } from './admin.dto';

type AdminRequest = { user: { sub: string } };

@Controller('api/admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  overview() { return this.admin.overview(); }

  @Get('deposits')
  deposits(@Query() query: AdminDepositsDto) { return this.admin.deposits(query); }

  @Post('deposits/:id/review')
  review(@Param('id') id: string, @Body() body: AdminNoteDto, @Req() req: AdminRequest) {
    return this.admin.reviewDeposit(id, req.user.sub, body.note);
  }

  @Post('deposits/:id/verify')
  verify(@Param('id') id: string, @Body() body: AdminVerifyDepositDto, @Req() req: AdminRequest) {
    return this.admin.verifyDeposit(id, req.user.sub, body);
  }

  @Get('withdrawals')
  withdrawals(@Query() query: AdminWithdrawalsDto) { return this.admin.withdrawals(query); }

  @Get('users')
  users(@Query() query: AdminPageDto) { return this.admin.users(query); }

  @Get('users/:id')
  user(@Param('id') id: string) { return this.admin.user(id); }

  @Get('transactions')
  transactions(@Query() query: AdminPageDto) { return this.admin.transactions(query); }

  @Get('audit')
  audit(@Query() query: AdminPageDto) { return this.admin.audit(query); }

  @Get('announcements')
  announcements(@Query() query: AdminPageDto) { return this.admin.announcements(query); }

  @Post('announcements')
  announce(@Body() body: AdminAnnouncementDto, @Req() req: AdminRequest) {
    return this.admin.announce(req.user.sub, body);
  }
}
