import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  PLATFORM_ADMIN_ROLE,
  type TeamMember,
  type TeamView,
} from '../../../application/use-cases/team.use-cases';
import {
  TEAM_ROLE_CODES,
  type TeamRoleDef,
} from '../../../domain/services/team';
import { PlannerAreasDto } from './weddings.dto';

const MEMBER_ROLES = [...TEAM_ROLE_CODES, PLATFORM_ADMIN_ROLE] as const;

const dateOnly = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export class TeamRoleDto {
  @ApiProperty({ enum: TEAM_ROLE_CODES })
  code!: (typeof TEAM_ROLE_CODES)[number];
  @ApiProperty() name!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ description: 'Ve todas las bodas o solo las que lleva.' })
  allWeddings!: boolean;
  @ApiProperty({ type: PlannerAreasDto }) areas!: PlannerAreasDto;
  @ApiProperty({
    description: 'Se puede dar y da acceso; si no, es un rol retirado.',
  })
  active!: boolean;

  static from(r: TeamRoleDef & { active: boolean }): TeamRoleDto {
    return { ...r, areas: { ...r.areas } };
  }
}

export class TeamWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) date!:
    | string
    | null;
  @ApiProperty() status!: string;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
  @ApiProperty({ description: 'Coordinadora principal (si no, en el equipo).' })
  coordinator!: boolean;
}

export class TeamMemberDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: String, nullable: true }) firstName!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastLoginAt!: Date | null;
  @ApiProperty({ description: 'Nunca ha entrado: invitación pendiente.' })
  pending!: boolean;
  @ApiProperty({ enum: MEMBER_ROLES }) role!: (typeof MEMBER_ROLES)[number];
  @ApiProperty() editable!: boolean;
  @ApiProperty({ type: [TeamWeddingDto] }) weddings!: TeamWeddingDto[];

  static from(m: TeamMember): TeamMemberDto {
    return {
      ...m,
      weddings: m.weddings.map((w) => ({ ...w, date: dateOnly(w.date) })),
    };
  }
}

export class TeamViewDto {
  @ApiProperty({ type: [TeamRoleDto] }) roles!: TeamRoleDto[];
  @ApiProperty({ type: [TeamMemberDto] }) members!: TeamMemberDto[];
  @ApiProperty() canManage!: boolean;

  static from(v: TeamView): TeamViewDto {
    return {
      roles: v.roles.map((r) => TeamRoleDto.from(r)),
      members: v.members.map((m) => TeamMemberDto.from(m)),
      canManage: v.canManage,
    };
  }
}

export class InviteTeamMemberDto {
  @ApiProperty()
  @IsEmail({}, { message: 'Escribe un email válido.' })
  email!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string | null;

  @ApiProperty({ enum: TEAM_ROLE_CODES })
  @IsIn(TEAM_ROLE_CODES)
  role!: (typeof TEAM_ROLE_CODES)[number];
}

export class ChangeTeamRoleDto {
  @ApiProperty({ enum: TEAM_ROLE_CODES })
  @IsIn(TEAM_ROLE_CODES)
  role!: (typeof TEAM_ROLE_CODES)[number];
}
