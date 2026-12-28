import { DynamicModule, Global, Module, Provider } from '@nestjs/common';
import {
  AUTH0_ADAPTER_OPTIONS,
  Auth0AdapterOptions,
  Auth0IdentityAdapter,
  AuthContextGuard,
  IDENTITY_PROVIDER_ADAPTER,
  IdentityProviderAdapter
} from './common/auth/auth-context.guard';
import { DatabaseService } from './common/database/database.service';
import { HealthController, RootController } from './health.controller';
import { AuditJobsModule } from './modules/audit-jobs/audit-jobs.module';
import {
  BILLING_PROVIDER_OPTIONS,
  BillingModule,
  BillingProviderOptions
} from './modules/billing/billing.module';
import { MyWorkModule } from './modules/domain-boundaries/boundaries.module';
import { BoardsPinsModule } from './modules/boards-pins/boards-pins.module';
import { ChatModule } from './modules/chat/chat.module';
import { CHAT_OPTIONS, ChatOptions } from './modules/chat/chat-files.service';
import { LayoutsModule } from './modules/layouts/layouts.module';
import { ContactsModule } from './modules/contacts/contacts.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { NotificationDeliveryModule } from './modules/notifications/notification-delivery.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { MeetingsModule } from './modules/meetings/meetings.module';
import { RemindersNotificationsModule } from './modules/reminders/reminders.module';
import { ItemReferencesModule } from './modules/schedule/item-references.module';
import { RsvpPageModule } from './modules/schedule/rsvp-page.controller';
import { EmailRepliesModule } from './modules/schedule/email-replies';
import { EmailDeliveryModule } from './modules/email-delivery/email-delivery.module';
import { PlatformModule } from './modules/platform/platform.module';
import { ScheduleMeetingsModule } from './modules/schedule/schedule.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { IdentityModule } from './modules/identity/identity.module';
import { AccountSettingsModule } from './modules/identity/account-settings.module';
import { LifecycleExportModule } from './modules/lifecycle-export/lifecycle-export.module';
import { NotesModule } from './modules/notes/notes.module';
import { OrganisationsModule } from './modules/organisations/organisations.module';
import { OrgSettingsModule } from './modules/organisations/org-settings.module';
import { PeopleTeamsModule } from './modules/people-teams/people-teams.module';
import { PolicyModule } from './modules/policy/policy.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { KeptItemsModule } from './modules/projects/kept-items.module';
import {
  OPENAI_ADAPTER_OPTIONS,
  OpenAiAdapterOptions,
  SearchAiModule
} from './modules/search-ai/search-ai.module';
import { WorkOverviewModule } from './modules/search-ai/work-overview.module';
import { RecordAiModule } from './modules/search-ai/record-ai.module';
import { AskConversationsModule } from './modules/search-ai/ask-conversations.module';
import { SourcesModule } from './modules/sources/sources.module';
import { SyncModule } from './modules/sync/sync.module';

export interface AppModuleOptions {
  identityAdapter?: IdentityProviderAdapter;
  databaseService?: DatabaseService;
  auth0Options?: Auth0AdapterOptions;
  billingOptions?: BillingProviderOptions;
  openAiOptions?: OpenAiAdapterOptions;
  chatOptions?: ChatOptions;
}

@Global()
@Module({})
export class CoreInfrastructureModule {
  static register(options?: AppModuleOptions): DynamicModule {
    const adapterProvider = options?.identityAdapter
      ? { provide: IDENTITY_PROVIDER_ADAPTER, useValue: options.identityAdapter }
      : { provide: IDENTITY_PROVIDER_ADAPTER, useClass: Auth0IdentityAdapter };

    const dbProvider = options?.databaseService
      ? { provide: DatabaseService, useValue: options.databaseService }
      : DatabaseService;

    const optionProviders: Provider[] = [
      { provide: AUTH0_ADAPTER_OPTIONS, useValue: options?.auth0Options ?? undefined },
      { provide: BILLING_PROVIDER_OPTIONS, useValue: options?.billingOptions ?? undefined },
      { provide: OPENAI_ADAPTER_OPTIONS, useValue: options?.openAiOptions ?? undefined },
      { provide: CHAT_OPTIONS, useValue: options?.chatOptions ?? undefined }
    ];

    return {
      module: CoreInfrastructureModule,
      providers: [dbProvider, adapterProvider, AuthContextGuard, ...optionProviders],
      exports: [
        DatabaseService,
        IDENTITY_PROVIDER_ADAPTER,
        AuthContextGuard,
        AUTH0_ADAPTER_OPTIONS,
        BILLING_PROVIDER_OPTIONS,
        OPENAI_ADAPTER_OPTIONS,
        CHAT_OPTIONS
      ]
    };
  }
}

@Module({})
export class AppModule {
  static forRoot(options?: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        CoreInfrastructureModule.register(options),
        IdentityModule,
        AccountSettingsModule,
        OrganisationsModule,
        OrgSettingsModule,
        PolicyModule,
        PeopleTeamsModule,
        ProjectsModule,
        KeptItemsModule,
        NotesModule,
        MyWorkModule,
        BoardsPinsModule,
        TasksModule,
        ScheduleMeetingsModule,
        RsvpPageModule,
        EmailRepliesModule,
        EmailDeliveryModule,
        PlatformModule,
        ItemReferencesModule,
        MeetingsModule,
        RemindersNotificationsModule,
        NotificationDeliveryModule,
        MaintenanceModule,
        ContactsModule,
        DashboardModule,
        SourcesModule,
        SearchAiModule,
        AskConversationsModule,
        WorkOverviewModule,
        RecordAiModule,
        ChatModule,
        LayoutsModule,
        BillingModule,
        LifecycleExportModule,
        SyncModule,
        AuditJobsModule
      ],
      controllers: [RootController, HealthController]
    };
  }
}
