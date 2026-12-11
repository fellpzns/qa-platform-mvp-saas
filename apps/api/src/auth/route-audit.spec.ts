import { INestApplication, RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ApplicationConfig, ModulesContainer } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { IS_PUBLIC_KEY, PROJECT_ROLE_KEY, TENANT_ROLE_KEY } from './decorators';

const PUBLIC_ROUTES = [
  'GET /auth/invitations/:token',
  'GET /auth/sso/status',
  'GET /health',
  'POST /auth/invitations/accept',
  'POST /auth/login',
];

const METHOD_NAME: Record<number, string> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.DELETE]: 'DELETE',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.ALL]: 'ALL',
  [RequestMethod.OPTIONS]: 'OPTIONS',
  [RequestMethod.HEAD]: 'HEAD',
};

type RouteRecord = {
  id: string;
  path: string;
  public: boolean;
  guards: string[];
  tenantRole: string | undefined;
  projectRole: string | undefined;
};

function asList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') return [value];
  return [''];
}

function joinRoute(controllerPath: string, methodPath: string): string {
  const left = controllerPath.replace(/^\/+|\/+$/g, '');
  const right = methodPath.replace(/^\/+|\/+$/g, '');
  if (!left && !right) return '/';
  if (!right) return `/${left}`;
  if (!left) return `/${right}`;
  return `/${left}/${right}`;
}

function meta(key: string, handler: object, classRef: object): unknown {
  const onMethod = Reflect.getMetadata(key, handler);
  if (onMethod !== undefined) return onMethod;
  return Reflect.getMetadata(key, classRef);
}

function guardNames(handler: object, classRef: object): string[] {
  const collected = [
    ...(Reflect.getMetadata(GUARDS_METADATA, classRef) ?? []),
    ...(Reflect.getMetadata(GUARDS_METADATA, handler) ?? []),
  ] as Array<{ name?: string }>;
  return collected.map((guard) => guard.name ?? 'anonymous');
}

function routesOf(app: INestApplication): RouteRecord[] {
  const modules = app.get(ModulesContainer);
  const routes: RouteRecord[] = [];
  for (const module of modules.values()) {
    for (const controller of module.controllers.values()) {
      const classRef = controller.metatype;
      if (!classRef?.prototype) continue;
      const controllerPaths = asList(Reflect.getMetadata(PATH_METADATA, classRef) ?? '');
      for (const property of Object.getOwnPropertyNames(classRef.prototype)) {
        const handler = classRef.prototype[property] as unknown;
        if (typeof handler !== 'function' || property === 'constructor') continue;
        const methodMeta = Reflect.getMetadata(METHOD_METADATA, handler) as number | number[] | undefined;
        if (methodMeta === undefined) continue;
        const methodPaths = asList(Reflect.getMetadata(PATH_METADATA, handler) ?? '/');
        const methods = (Array.isArray(methodMeta) ? methodMeta : [methodMeta]).map(
          (method) => METHOD_NAME[method] ?? String(method),
        );
        for (const controllerPath of controllerPaths) {
          for (const methodPath of methodPaths) {
            const path = joinRoute(controllerPath, methodPath);
            for (const method of methods) {
              routes.push({
                id: `${method} ${path}`,
                path,
                public: Boolean(meta(IS_PUBLIC_KEY, handler, classRef)),
                guards: guardNames(handler, classRef),
                tenantRole: meta(TENANT_ROLE_KEY, handler, classRef) as string | undefined,
                projectRole: meta(PROJECT_ROLE_KEY, handler, classRef) as string | undefined,
              });
            }
          }
        }
      }
    }
  }
  return routes;
}

function globalGuardNames(app: INestApplication): string[] {
  const registered = app
    .get(ApplicationConfig)
    .getGlobalGuards()
    .map((guard) => guard.constructor.name);
  const modules = app.get(ModulesContainer);
  const declared: string[] = [];
  for (const module of modules.values()) {
    for (const wrapper of module.providers.values()) {
      const token = String(wrapper.token ?? '');
      if (!token.startsWith('APP_GUARD')) continue;
      const metatype = wrapper.metatype as { name?: string } | null;
      if (metatype?.name) declared.push(metatype.name);
    }
  }
  return [...new Set([...registered, ...declared])];
}

describe('registered route audit', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({
        onModuleInit: async () => undefined,
        onModuleDestroy: async () => undefined,
        $connect: async () => undefined,
        $disconnect: async () => undefined,
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('protects every non-public route and requires a project role on :projectId routes', () => {
    const routes = routesOf(app);
    const globalGuards = globalGuardNames(app);
    const ids = routes.map((route) => route.id).sort();

    expect(globalGuards).toEqual(expect.arrayContaining(['SessionAuthGuard', 'CsrfGuard']));
    expect(routes.filter((route) => route.public).map((route) => route.id).sort()).toEqual(
      [...PUBLIC_ROUTES].sort(),
    );
    expect(ids).toEqual(
      expect.arrayContaining([
        'GET /health',
        'POST /auth/login',
        'GET /members',
        'POST /members/invite',
        'PATCH /members/:userId/role',
        'PUT /members/:userId/projects/:projectId',
        'DELETE /members/:userId/projects/:projectId',
        'DELETE /members/:userId',
        'GET /projects',
        'GET /projects/:projectId',
        'PATCH /projects/:projectId',
      ]),
    );

    const projectRoutes = routes.filter((route) => route.path.includes(':projectId'));
    expect(projectRoutes.length).toBeGreaterThan(0);
    const outsideAuthAndHealth = routes.filter(
      (route) => route.path !== '/health' && !route.path.startsWith('/auth'),
    );
    expect(outsideAuthAndHealth.length).toBeGreaterThan(0);
    for (const route of routes) {
      const authOrHealth = route.path === '/health' || route.path.startsWith('/auth');
      if (!authOrHealth) {
        expect(route.public).toBe(false);
        expect(
          globalGuards.includes('SessionAuthGuard') || route.guards.includes('SessionAuthGuard'),
        ).toBe(true);
        expect(route.tenantRole).toBeTruthy();
        expect(route.guards).toContain('TenantMembershipGuard');
      } else if (!route.public) {
        expect(
          globalGuards.includes('SessionAuthGuard') || route.guards.includes('SessionAuthGuard'),
        ).toBe(true);
      }
      if (route.path.includes(':projectId')) {
        expect(route.projectRole).toBeTruthy();
        expect(route.guards).toContain('ProjectMembershipGuard');
      }
    }

    const unprotected = routes.filter(
      (route) =>
        !route.public &&
        !globalGuards.includes('SessionAuthGuard') &&
        !route.guards.includes('SessionAuthGuard'),
    );
    expect(unprotected).toEqual([]);
  });
});
