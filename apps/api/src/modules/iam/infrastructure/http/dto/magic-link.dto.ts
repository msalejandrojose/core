import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RequestMagicLinkDto {
  @ApiProperty({
    description: 'Email de la cuenta. Si existe, recibe un enlace para entrar.',
  })
  @IsEmail()
  email!: string;
}

export class VerifyMagicLinkDto {
  @ApiProperty({ description: 'Token del enlace recibido por email.' })
  @IsString()
  @MinLength(20)
  @MaxLength(128)
  token!: string;
}
