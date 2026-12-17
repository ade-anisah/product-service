import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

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

@Injectable()
export class UserClientService {
  private readonly logger = new Logger(UserClientService.name);

  constructor(private readonly httpService: HttpService) {}

  async findUserById(userId: number): Promise<UserData | null> {
    const startedAt = Date.now();
    try {
      this.logger.log(`Memanggil User Service untuk user ID: ${userId}`);

      const response = await firstValueFrom(
        this.httpService.get<UserServiceResponse>(`/users/${userId}`),
      );

      this.logger.log(
        `User Service merespons dengan status: ${response.status} (${Date.now() - startedAt}ms)`,
      );
      return response.data.data;
    } catch (error) {
      const axiosError = error as AxiosError;

      if (axiosError.response?.status === 404) {
        this.logger.warn(`User dengan ID ${userId} tidak ditemukan`);
        return null;
      }

      if (axiosError.code === 'ECONNREFUSED') {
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
}