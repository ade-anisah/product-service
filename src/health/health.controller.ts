import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { UserClientService } from '../user-client/user-client.service';

@Controller('health')
export class HealthController {
  constructor(private readonly userClientService: UserClientService) {}

  @Get()
  async check() {
    const userService = await this.userClientService.checkHealth();

    const body = {
      status: userService.reachable ? 'ok' : 'degraded',
      service: 'product-service',
      dependencies: {
        userService: userService.reachable ? 'up' : 'down',
        responseTimeMs: userService.responseTimeMs,
      },
    };

    if (!userService.reachable) {
      throw new ServiceUnavailableException(body);
    }
    return body;
  }
}