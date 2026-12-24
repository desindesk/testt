import { Body, Controller, Delete, Get, Module, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AddMeetingAttachmentRequest, AddMeetingAttachmentRequestSchema } from '@cwos/api-contracts';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth } from '../../common/auth/auth-context.guard';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PolicyModule } from '../policy/policy.module';
import { ItemReferencesService } from './item-references.service';
import { ScheduleMeetingsModule, ScheduleService } from './schedule.module';

@Controller('v1/schedule/:itemId')
@UseGuards(AuthContextGuard)
export class ItemReferencesController {
  constructor(private readonly references: ItemReferencesService, private readonly schedule: ScheduleService) {}

  @Get('attachments')
  async list(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    await this.schedule.getItem(auth, itemId);
    return { attachments: await this.references.attachments(auth, itemId) };
  }

  @Get('reference-candidates')
  candidates(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string, @Query('q') q = '', @Query('events') events?: string) {
    return this.references.candidates(auth, itemId, q.slice(0, 200), events === 'true');
  }

  @Post('attachments')
  add(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string, @Body(new ZodValidationPipe(AddMeetingAttachmentRequestSchema)) body: AddMeetingAttachmentRequest) {
    return this.references.addAttachment(auth, itemId, body.inclusionId);
  }

  @Delete('attachments/:attachmentId')
  remove(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string, @Param('attachmentId') attachmentId: string) {
    return this.references.removeAttachment(auth, itemId, attachmentId);
  }
}

@Module({ imports: [ScheduleMeetingsModule, PolicyModule], controllers: [ItemReferencesController], providers: [ItemReferencesService], exports: [ItemReferencesService] })
export class ItemReferencesModule {}
