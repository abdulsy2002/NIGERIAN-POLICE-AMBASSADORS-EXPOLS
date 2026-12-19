import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

const CONNECT_RETRY_ATTEMPTS = 3;
const CONNECT_RETRY_DELAY_MS = 2000;
const RETRYABLE_CONNECT_ERROR_CODES = new Set(['P1001', 'P1002', 'P1017']);

function getPrismaClientOptions() {
  const configuredLimit = process.env.PRISMA_CONNECTION_LIMIT;
  if (configuredLimit === undefined) return {};

  if (!/^\d+$/.test(configuredLimit) || Number(configuredLimit) < 1 || Number(configuredLimit) > 100) {
    throw new Error('PRISMA_CONNECTION_LIMIT must be an integer between 1 and 100');
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required when PRISMA_CONNECTION_LIMIT is configured');
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(process.env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL');
  }
  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
    throw new Error('DATABASE_URL must use PostgreSQL');
  }
  databaseUrl.searchParams.set('connection_limit', configuredLimit);
  return { datasources: { db: { url: databaseUrl.toString() } } };
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super(getPrismaClientOptions());
  }

  async onModuleInit() {
    for (let attempt = 1; attempt <= CONNECT_RETRY_ATTEMPTS; attempt++) {
      try {
        await this.$connect();
        return;
      } catch (error) {
        const errorCode =
          error instanceof Prisma.PrismaClientInitializationError ? error.errorCode : undefined;
        const isRetryable = errorCode ? RETRYABLE_CONNECT_ERROR_CODES.has(errorCode) : false;

        if (!isRetryable || attempt === CONNECT_RETRY_ATTEMPTS) {
          throw error;
        }

        const delayMs = CONNECT_RETRY_DELAY_MS * attempt;
        this.logger.warn(
          `Database connection failed (${errorCode}) on attempt ${attempt}/${CONNECT_RETRY_ATTEMPTS}; retrying in ${delayMs}ms`,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}