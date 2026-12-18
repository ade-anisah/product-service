import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError, AxiosResponse } from 'axios';

export interface UserData {
  id: number;
  name: string;
  email: string;
  role: string;
}

// Bentuk response User Service: dibungkus TransformInterceptor milik user-service
interface UserServiceResponse {
  statusCode: number;
  message: string;
  data: UserData;
  timestamp: string;
}

const CONNECTION_ERROR_CODES = ['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN'];
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

@Injectable()
export class UserClientService {
  private readonly logger = new Logger(UserClientService.name);

  // Tugas 4b: cache sederhana di memori (userId -> data user)
  private readonly userCache = new Map<number, UserData>();

  constructor(private readonly httpService: HttpService) {}

  async findUserById(userId: number): Promise<UserData | null> {
    const startedAt = Date.now();
    try {
      this.logger.log(`Memanggil User Service untuk user ID: ${userId}`);

      const response = await this.getWithRetry<UserServiceResponse>(`/users/${userId}`);

      this.logger.log(
        `User Service merespons dengan status: ${response.status} (${Date.now() - startedAt}ms)`,
      );
      const user = response.data.data;
      this.userCache.set(userId, user);
      return user;
    } catch (error) {
      const axiosError = error as AxiosError;

      if (axiosError.response?.status === 404) {
        this.logger.warn(`User dengan ID ${userId} tidak ditemukan`);
        this.userCache.delete(userId);
        return null;
      }

      if (this.isConnectionError(axiosError)) {
        // Tugas 4b: fallback ke data cache kalau ada
        const cachedUser = this.userCache.get(userId);
        if (cachedUser) {
          this.logger.warn(
            `User Service tidak dapat dihubungi, memakai data cache untuk user ID ${userId}`,
          );
          return cachedUser;
        }
        this.logger.error('User Service tidak dapat dihubungi');
        throw new ServiceUnavailableException('User Service sedang tidak tersedia');
      }

      if (axiosError.code === 'ECONNABORTED' || axiosError.code === 'ETIMEDOUT') {
        this.logger.error(`Request ke User Service timeout (${Date.now() - startedAt}ms)`);
        throw new GatewayTimeoutException('User Service timeout');
      }

      this.logger.error(
        `Error saat memanggil User Service: ${axiosError.message} (code: ${axiosError.code})`,
      );
      throw new BadGatewayException('Gagal berkomunikasi dengan User Service');
    }
  }

  async validateUserExists(userId: number): Promise<boolean> {
    const user = await this.findUserById(userId);
    return user !== null;
  }

  // Tugas 4c: dipakai HealthController
  async checkHealth(): Promise<{ reachable: boolean; responseTimeMs: number }> {
    const startedAt = Date.now();
    try {
      await firstValueFrom(this.httpService.get('/users', { timeout: 2000 }));
      return { reachable: true, responseTimeMs: Date.now() - startedAt };
    } catch (error) {
      const axiosError = error as AxiosError;
      // Kalau ada response HTTP (apa pun statusnya), service dianggap hidup
      return { reachable: !!axiosError.response, responseTimeMs: Date.now() - startedAt };
    }
  }

  private isConnectionError(error: AxiosError): boolean {
    return !!error.code && CONNECTION_ERROR_CODES.includes(error.code);
  }

  // Tugas 4a: retry 3 kali, hanya untuk kegagalan koneksi (bukan timeout, bukan response HTTP)
  private async getWithRetry<T>(url: string): Promise<AxiosResponse<T>> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await firstValueFrom(this.httpService.get<T>(url));
      } catch (error) {
        lastError = error;
        if (!this.isConnectionError(error as AxiosError) || attempt === MAX_ATTEMPTS) {
          throw error;
        }
        this.logger.warn(
          `Percobaan ${attempt}/${MAX_ATTEMPTS} gagal (${(error as AxiosError).code}), mencoba lagi dalam ${RETRY_DELAY_MS}ms`,
        );
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
    throw lastError;
  }
}