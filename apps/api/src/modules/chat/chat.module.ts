import {
  Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { z } from 'zod';
import {
  ChatGroupUpdateRequest, ChatGroupUpdateRequestSchema, ChatOrgSettingsRequest, ChatOrgSettingsRequestSchema,
  ChatPersonalStateRequest, ChatPersonalStateRequestSchema, ChatReactionRequest, ChatReactionRequestSchema,
  ChatReceiptRequest, ChatReceiptRequestSchema, ChatSettingsRequest, ChatSettingsRequestSchema,
  ChatSummariseRequest, ChatSummariseRequestSchema, CreateChatConversationRequest, CreateChatConversationRequestSchema,
  EditChatMessageRequest, EditChatMessageRequestSchema, SendChatMessageRequest, SendChatMessageRequestSchema
} from '@cwos/api-contracts';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth, RequestWithAuth } from '../../common/auth/auth-context.guard';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuthRateLimitService } from '../identity/auth-rate-limit.service';
import { PolicyModule } from '../policy/policy.module';
import { ScheduleMeetingsModule } from '../schedule/schedule.module';
import { SearchAiModule } from '../search-ai/search-ai.module';
import { TaskCoreModule } from '../tasks/task-core.service';
import { CHAT_UPLOAD_HARD_LIMIT, ChatFilesService } from './chat-files.service';
import { ChatRealtimeService } from './chat-realtime.service';
import { ChatService } from './chat.service';

type Auth = AuthenticatedRequestContext;
const body = <T>(schema: z.ZodSchema<T>) => new ZodValidationPipe(schema);
const PinSchema = z.object({ pinned: z.boolean() });
const LinkSchema = z.object({ projectId: z.string().uuid().nullable() });

@Controller('v1/chat')
@UseGuards(AuthContextGuard)
export class ChatController {
  constructor(private readonly chat: ChatService, private readonly realtime: ChatRealtimeService) {}

  @Get('events')
  events(@Req() req: RequestWithAuth, @Res() res: Response) { this.realtime.open(req, res); }

  @Get('capabilities')
  capabilities(@CurrentAuth() auth: Auth) { return this.chat.capabilities(auth); }

  @Get('unread')
  unread(@CurrentAuth() auth: Auth) { return this.chat.unreadTotal(auth); }

  @Get('settings')
  settings(@CurrentAuth() auth: Auth) { return this.chat.settings(auth); }

  @Put('settings')
  updateSettings(@CurrentAuth() auth: Auth, @Body(body(ChatSettingsRequestSchema)) input: ChatSettingsRequest) {
    return this.chat.updateSettings(auth, input);
  }

  @Get('org-settings')
  orgSettings(@CurrentAuth() auth: Auth) { return this.chat.orgSettings(auth); }

  @Put('org-settings')
  updateOrgSettings(@CurrentAuth() auth: Auth, @Body(body(ChatOrgSettingsRequestSchema)) input: ChatOrgSettingsRequest) {
    return this.chat.updateOrgSettings(auth, input);
  }

  @Get('search')
  search(@CurrentAuth() auth: Auth, @Query() query: { q?: string; conversationId?: string }) { return this.chat.search(auth, query); }

  @Get('conversations')
  list(@CurrentAuth() auth: Auth, @Query() query: { cursor?: string; archived?: string; q?: string }) { return this.chat.list(auth, query); }

  @Post('conversations')
  create(@CurrentAuth() auth: Auth, @Body(new ZodValidationPipe(CreateChatConversationRequestSchema)) input: CreateChatConversationRequest) {
    return this.chat.create(auth, input);
  }

  @Get('conversations/:id')
  get(@CurrentAuth() auth: Auth, @Param('id') id: string) { return this.chat.getConversation(auth, id); }

  @Patch('conversations/:id')
  updateGroup(@CurrentAuth() auth: Auth, @Param('id') id: string, @Body(new ZodValidationPipe(ChatGroupUpdateRequestSchema as z.ZodSchema<ChatGroupUpdateRequest>)) input: ChatGroupUpdateRequest) {
    return this.chat.updateGroup(auth, id, input);
  }

  @Get('conversations/:id/participants')
  participants(@CurrentAuth() auth: Auth, @Param('id') id: string) { return this.chat.participants(auth, id); }

  @Patch('conversations/:id/state')
  state(@CurrentAuth() auth: Auth, @Param('id') id: string, @Body(body(ChatPersonalStateRequestSchema)) input: ChatPersonalStateRequest) {
    return this.chat.setPersonalState(auth, id, input);
  }

  @Post('conversations/:id/receipts')
  @HttpCode(200)
  receipts(@CurrentAuth() auth: Auth, @Param('id') id: string, @Body(body(ChatReceiptRequestSchema)) input: ChatReceiptRequest) {
    return this.chat.acknowledge(auth, id, input);
  }

  @Post('conversations/:id/typing')
  @HttpCode(200)
  typing(@CurrentAuth() auth: Auth, @Param('id') id: string) { return this.chat.typing(auth, id); }

  @Post('conversations/:id/summarise')
  @HttpCode(200)
  summarise(@CurrentAuth() auth: Auth, @Param('id') id: string, @Body(body(ChatSummariseRequestSchema)) input: ChatSummariseRequest) {
    return this.chat.summarise(auth, id, input);
  }

  @Get('conversations/:id/messages')
  messages(@CurrentAuth() auth: Auth, @Param('id') id: string, @Query() query: { before?: string; after?: string; around?: string; pinned?: string }) {
    return this.chat.messages(auth, id, query);
  }

  @Post('conversations/:id/messages')
  send(@CurrentAuth() auth: Auth, @Param('id') id: string, @Body(new ZodValidationPipe(SendChatMessageRequestSchema as z.ZodSchema<SendChatMessageRequest>)) input: SendChatMessageRequest) {
    return this.chat.send(auth, id, input);
  }

  @Patch('conversations/:id/messages/:messageId')
  edit(@CurrentAuth() auth: Auth, @Param('id') id: string, @Param('messageId') messageId: string,
    @Body(new ZodValidationPipe(EditChatMessageRequestSchema as z.ZodSchema<EditChatMessageRequest>)) input: EditChatMessageRequest) {
    return this.chat.edit(auth, id, messageId, input);
  }

  @Delete('conversations/:id/messages/:messageId')
  remove(@CurrentAuth() auth: Auth, @Param('id') id: string, @Param('messageId') messageId: string) { return this.chat.remove(auth, id, messageId); }

  @Put('conversations/:id/messages/:messageId/reactions')
  react(@CurrentAuth() auth: Auth, @Param('id') id: string, @Param('messageId') messageId: string, @Body(body(ChatReactionRequestSchema)) input: ChatReactionRequest) {
    return this.chat.react(auth, id, messageId, input.emoji, input.active);
  }

  @Put('conversations/:id/messages/:messageId/pin')
  pin(@CurrentAuth() auth: Auth, @Param('id') id: string, @Param('messageId') messageId: string, @Body(body(PinSchema)) input: { pinned: boolean }) {
    return this.chat.setPinned(auth, id, messageId, input.pinned);
  }

  @Put('conversations/:id/messages/:messageId/project')
  link(@CurrentAuth() auth: Auth, @Param('id') id: string, @Param('messageId') messageId: string, @Body(body(LinkSchema)) input: { projectId: string | null }) {
    return this.chat.linkProject(auth, id, messageId, input.projectId);
  }

  @Post('conversations/:id/attachments')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CHAT_UPLOAD_HARD_LIMIT, files: 1, fields: 0 } }))
  upload(@CurrentAuth() auth: Auth, @Param('id') id: string, @UploadedFile() file?: { originalname: string; buffer: Buffer }) {
    return this.chat.upload(auth, id, file);
  }

  @Delete('attachments/:attachmentId')
  discard(@CurrentAuth() auth: Auth, @Param('attachmentId') id: string) { return this.chat.discardUpload(auth, id); }

  @Get('attachments/:attachmentId')
  async download(@CurrentAuth() auth: Auth, @Param('attachmentId') id: string, @Res() res: Response) {
    const file = await this.chat.download(auth, id);
    res.set({
      'Content-Type': file.mediaType, 'Content-Length': String(file.bytes.length), 'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
      'Content-Disposition': `${file.inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`
    }).end(file.bytes);
  }
}

@Module({
  imports: [PolicyModule, TaskCoreModule, ScheduleMeetingsModule, SearchAiModule],
  controllers: [ChatController],
  providers: [ChatService, ChatFilesService, ChatRealtimeService, AuthRateLimitService],
  exports: [ChatService]
})
export class ChatModule {}
