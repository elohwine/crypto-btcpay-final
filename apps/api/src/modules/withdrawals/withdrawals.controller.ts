import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { WithdrawalsService } from './withdrawals.service';
import { AdminNoteDto, AdminRejectDto } from '../admin/admin.dto';

@Controller('api/admin/withdrawals')
@UseGuards(JwtAuthGuard, AdminGuard)
export class WithdrawalsController {
  constructor(private withdrawalsService: WithdrawalsService) {}

  /**
   * GET /api/admin/withdrawals/pending
   * List all pending withdrawal requests (admin only)
   */
  @Get('pending')
  async getPendingRequests(
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Req() req?: any,
  ) {
    return this.withdrawalsService.getPendingRequests(
      limit || 50,
      offset || 0,
    );
  }

  /**
   * POST /api/admin/withdrawals/:id/approve
   * Approve a withdrawal request
   */
  @Post(':id/approve')
  async approveWithdrawal(@Param('id') id: string, @Body() body: AdminNoteDto, @Req() req: any) {
    return this.withdrawalsService.approveWithdrawal(id, req.user.sub, body.note);
  }

  /**
   * POST /api/admin/withdrawals/:id/reject
   * Reject a withdrawal request
   */
  @Post(':id/reject')
  async rejectWithdrawal(
    @Param('id') id: string,
    @Body() body: AdminRejectDto,
    @Req() req: any,
  ) {
    return this.withdrawalsService.rejectWithdrawal(id, req.user.sub, body.reason);
  }

  /**
   * POST /api/admin/withdrawals/:id/broadcast
   * Broadcast approved withdrawal to blockchain
   */
  @Post(':id/broadcast')
  async broadcastWithdrawal(@Param('id') id: string, @Req() req: any) {
    const txHash = await this.withdrawalsService.broadcastWithdrawal(id);
    return { ok: true, txHash };
  }

  /**
   * GET /api/admin/withdrawals/user/:userId
   * Get withdrawal history for a specific user
   */
  @Get('user/:userId')
  async getUserWithdrawals(
    @Param('userId') userId: string,
    @Query('limit') limit?: number,
    @Req() req?: any,
  ) {
    return this.withdrawalsService.getUserWithdrawals(userId, limit || 20);
  }

  /**
   * POST /api/admin/withdrawals/monitor
   * Monitor and complete settled withdrawals (runs as cron job)
   */
  @Post('monitor')
  async monitorWithdrawals(@Req() req: any) {
    await this.withdrawalsService.monitorAndCompleteWithdrawals();
    return { ok: true, message: 'Withdrawal monitoring completed' };
  }
}
