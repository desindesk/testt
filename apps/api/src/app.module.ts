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
import {
  MyWorkModule,
  RemindersNotificationsModule,
  ScheduleMeetingsModule
} from './modules/domain-boundaries/boundaries.module';
import { ContactsModule } from './modules/contacts/contacts.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { IdentityModule } from './modules/identity/identity.module';
import { LifecycleExportModule } from './modules/lifecycle-export/lifecycle-export.module';
import { NotesModule } from './modules/notes/notes.module';
import { OrganisationsModule } from './modules/organisations/organisations.module';
import { PeopleTeamsModule } from './modules/people-teams/people-teams.module';
import { PolicyModule } from './modules/policy/policy.module';
import { ProjectsModule } from './modules/projects/projects.module';
import {
  OPENAI_ADAPTER_OPTIONS,
  OpenAiAdapterOptions,
  SearchAiModule
} from './modules/search-ai/search-ai.module';
import { SourcesModule } from './modules/sources/sources.module';
import { SyncModule } from './modules/sync/sync.module';

export interface AppModuleOptions {
  identityAdapter?: IdentityProviderAdapter;
  databaseService?: DatabaseService;
  auth0Options?: Auth0AdapterOptions;
  billingOptions?: BillingProviderOptions;
  openAiOptions?: OpenAiAdapterOptions;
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
      { provide: OPENAI_ADAPTER_OPTIONS, useValue: options?.openAiOptions ?? undefined }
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
        OPENAI_ADAPTER_OPTIONS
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
        OrganisationsModule,
        PolicyModule,
        PeopleTeamsModule,
        ProjectsModule,
        NotesModule,
        MyWorkModule,
        TasksModule,
        ScheduleMeetingsModule,
        RemindersNotificationsModule,
        ContactsModule,
        SourcesModule,
        SearchAiModule,
        BillingModule,
        LifecycleExportModule,
        SyncModule,
        AuditJobsModule
      ],
      controllers: [RootController, HealthController]
    };
  }
}
