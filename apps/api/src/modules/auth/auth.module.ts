import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtSecretsProvider } from '../../common/auth/jwt-secrets';
import { RolesModule } from '../roles/roles.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [JwtModule.register({}), RolesModule],
  controllers: [AuthController],
  providers: [AuthService, JwtSecretsProvider],
  exports: [AuthService, JwtModule, JwtSecretsProvider],
})
export class AuthModule {}
