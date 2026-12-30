import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  Dish,
  Menu,
  SeatGuest,
  Table,
} from '../../../application/ports/wedding-catering-repository.port';
import type {
  KitchenSheet,
  WeddingMenusView,
} from '../../../application/use-cases/catering.use-cases';
import type { SeatingView } from '../../../application/use-cases/seating.use-cases';
import {
  dietText,
  GUEST_DIETS,
  hasNeeds,
  type GuestDiet,
} from '../../../domain/services/diet';
import { DISH_COURSES, MENU_KINDS } from '../../../domain/services/menus';
import { AllergenDto } from './guests.dto';

const SHAPES = ['ROUND', 'RECTANGULAR', 'IMPERIAL', 'SQUARE'] as const;
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

// ── Respuestas ───────────────────────────────────────────────────────────

export class DishDto {
  @ApiProperty() id!: string;
  @ApiProperty() venueId!: string;
  @ApiProperty({ example: 'Lubina a la sal' }) name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ enum: DISH_COURSES }) course!: (typeof DISH_COURSES)[number];
  @ApiProperty() isVegetarian!: boolean;
  @ApiProperty() isVegan!: boolean;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: [AllergenDto] }) allergens!: AllergenDto[];
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'Cuándo se confirmó la lista de alérgenos (aunque esté vacía). `null` = sin revisar.',
  })
  allergensReviewedAt!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Quién la confirmó. Solo en la carta de la finca.',
  })
  allergensReviewedBy!: string | null;

  static from(d: Dish): DishDto {
    return {
      ...d,
      allergensReviewedAt: iso(d.allergensReviewedAt),
      allergens: d.allergens.map((a) => AllergenDto.from(a)),
    };
  }
}

export class MenuDto {
  @ApiProperty() id!: string;
  @ApiProperty() venueId!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'null = menú de la carta de la finca.',
  })
  weddingId!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: MENU_KINDS }) kind!: (typeof MENU_KINDS)[number];
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Céntimos por persona, IVA incluido.',
  })
  pricePerPersonCents!: number | null;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  sentToKitchenAt!: string | null;
  @ApiProperty({ type: [DishDto], description: 'Platos en orden.' })
  dishes!: DishDto[];
  @ApiProperty({
    description: 'Invitados (que no han dicho que no) con este menú.',
  })
  guestsCount!: number;

  static from(m: Menu): MenuDto {
    return {
      ...m,
      sentToKitchenAt: iso(m.sentToKitchenAt),
      // Los menús también los ven los novios: sin nombres del equipo.
      dishes: m.dishes.map((d) => ({
        ...DishDto.from(d),
        allergensReviewedBy: null,
      })),
    };
  }
}

export class WeddingMenusDto {
  @ApiProperty({
    description:
      'Puede elegir y editar los menús (organizador o gerente de la finca).',
  })
  canEdit!: boolean;
  @ApiProperty({
    description: 'Puede asignar menús a los invitados (organizador o novios).',
  })
  canAssign!: boolean;
  @ApiProperty({ type: [MenuDto] }) menus!: MenuDto[];
  @ApiProperty({
    type: [MenuDto],
    description: 'Carta de la finca para añadir.',
  })
  catalog!: MenuDto[];

  static from(v: WeddingMenusView): WeddingMenusDto {
    return {
      canEdit: v.canEdit,
      canAssign: v.canAssign,
      menus: v.menus.map((m) => MenuDto.from(m)),
      catalog: v.catalog.map((m) => MenuDto.from(m)),
    };
  }
}

export class KitchenTotalsDto {
  @ApiProperty() attending!: number;
  @ApiProperty() pending!: number;
  @ApiProperty() babies!: number;
  @ApiProperty() withoutMenu!: number;
  @ApiProperty({ description: 'Invitados con alérgenos que su menú lleva.' })
  conflicts!: number;
}

export class KitchenDishDto {
  @ApiProperty() name!: string;
  @ApiProperty({ enum: DISH_COURSES }) course!: (typeof DISH_COURSES)[number];
  @ApiProperty({ type: [String] }) allergens!: string[];
  @ApiProperty({
    description: 'Si es `false`, la lista de alérgenos no está confirmada.',
  })
  allergensReviewed!: boolean;
}

export class KitchenMenuDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: MENU_KINDS }) kind!: (typeof MENU_KINDS)[number];
  @ApiProperty({ type: [KitchenDishDto] }) dishes!: KitchenDishDto[];
  @ApiProperty() attending!: number;
  @ApiProperty() pending!: number;
}

export class KitchenAdaptationDto {
  @ApiProperty() guestId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() groupName!: string;
  @ApiProperty({ type: String, nullable: true }) tableName!: string | null;
  @ApiProperty({ type: String, nullable: true }) menuName!: string | null;
  @ApiProperty({ type: [String] }) allergens!: string[];
  @ApiProperty({ type: String, nullable: true }) dietaryNotes!: string | null;
  @ApiProperty({ enum: GUEST_DIETS, nullable: true }) diet!: GuestDiet | null;
  @ApiProperty() isPregnant!: boolean;
  @ApiProperty() severeAllergy!: boolean;
  @ApiProperty({
    type: [String],
    description: 'Platos de su menú con alguno de sus alérgenos.',
  })
  conflicts!: string[];
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Por qué no se ha podido comprobar contra los platos (sin menú, menú vacío o una indicación escrita). `null` si está comprobado.',
  })
  unchecked!: string | null;
  @ApiProperty({ enum: ['PENDING', 'ATTENDING'] }) rsvpStatus!:
    'PENDING' | 'ATTENDING';
}

export class KitchenNoteDto {
  @ApiProperty() groupName!: string;
  @ApiProperty() note!: string;
}

export class KitchenSheetDto {
  @ApiProperty({
    description:
      'Quien pregunta no puede ver las alergias: vienen vacías aunque las haya.',
  })
  dietsHidden!: boolean;
  @ApiProperty() weddingTitle!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) date!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  sentToKitchenAt!: string | null;
  @ApiProperty({ type: KitchenTotalsDto }) totals!: KitchenTotalsDto;
  @ApiProperty({ type: [KitchenMenuDto] }) menus!: KitchenMenuDto[];
  @ApiProperty({ type: [KitchenAdaptationDto] })
  adaptations!: KitchenAdaptationDto[];
  @ApiProperty({
    type: [KitchenNoteDto],
    description: 'Mensajes escritos al responder la invitación.',
  })
  notes!: KitchenNoteDto[];

  static from(s: KitchenSheet): KitchenSheetDto {
    return { ...s, date: day(s.date), sentToKitchenAt: iso(s.sentToKitchenAt) };
  }
}

export class SendToKitchenResultDto {
  @ApiProperty({ type: KitchenSheetDto }) sheet!: KitchenSheetDto;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Email de la finca al que se mandó la hoja.',
  })
  emailedTo!: string | null;
}

export class AutoAssignResultDto {
  @ApiProperty() assigned!: number;
}

export class TableDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) spaceId!: string | null;
  @ApiProperty({ example: 'Mesa 1' }) name!: string;
  @ApiProperty({ type: Number, nullable: true }) number!: number | null;
  @ApiProperty({ enum: SHAPES }) shape!: (typeof SHAPES)[number];
  @ApiProperty({ description: 'Máximo de personas.' }) seats!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Mínimo de personas; `null` si no hay.',
  })
  minSeats!: number | null;
  @ApiProperty({
    description:
      'Solo se asigna la mesa: cada uno se sienta donde quiere y sus invitados no llevan número de silla.',
  })
  freeSeating!: boolean;
  @ApiProperty() isHeadTable!: boolean;
  @ApiProperty({ description: 'Posición en el plano, en metros.' })
  posX!: number;
  @ApiProperty() posY!: number;
  @ApiProperty({ description: 'Grados.' }) rotation!: number;

  static from(t: Table): TableDto {
    return {
      id: t.id,
      spaceId: t.spaceId,
      name: t.name,
      number: t.number,
      shape: t.shape,
      seats: t.seats,
      minSeats: t.minSeats,
      freeSeating: t.freeSeating,
      isHeadTable: t.isHeadTable,
      posX: t.posX,
      posY: t.posY,
      rotation: t.rotation,
    };
  }
}

export class SeatGuestDto {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() groupName!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;
  @ApiProperty({ enum: ['ADULT', 'CHILD', 'BABY'] }) ageGroup!:
    'ADULT' | 'CHILD' | 'BABY';
  @ApiProperty({ enum: ['PENDING', 'ATTENDING', 'DECLINED'] })
  rsvpStatus!: 'PENDING' | 'ATTENDING' | 'DECLINED';
  @ApiProperty({ type: String, nullable: true }) menuId!: string | null;
  @ApiProperty({ type: String, nullable: true }) tableId!: string | null;
  @ApiProperty({ type: Number, nullable: true }) seatNumber!: number | null;
  @ApiProperty({ description: 'Tiene alergias o dieta especial.' })
  hasDiet!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Sus alergias, dieta e indicaciones en una línea. `null` si no tiene o si quien pregunta no puede verlas.',
  })
  needs!: string | null;
  @ApiProperty() severeAllergy!: boolean;

  static from(g: SeatGuest): SeatGuestDto {
    return {
      id: g.id,
      groupId: g.groupId,
      groupName: g.groupName,
      firstName: g.firstName,
      lastName: g.lastName,
      ageGroup: g.ageGroup,
      rsvpStatus: g.rsvpStatus,
      menuId: g.menuId,
      tableId: g.tableId,
      seatNumber: g.seatNumber,
      hasDiet: hasNeeds(g),
      needs: dietText(g),
      severeAllergy: g.severeAllergy,
    };
  }
}

export class SpaceRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class SeatingDto {
  @ApiProperty({
    description: 'Puede mover mesas y sentar invitados (organizador o novios).',
  })
  canEdit!: boolean;
  @ApiProperty({
    description: 'Si no, las alergias vienen vacías aunque las haya.',
  })
  canSeeDiets!: boolean;
  @ApiProperty({ type: [TableDto] }) tables!: TableDto[];
  @ApiProperty({ type: [SeatGuestDto] }) guests!: SeatGuestDto[];
  @ApiProperty({ type: [SpaceRefDto] }) spaces!: SpaceRefDto[];

  static from(v: SeatingView): SeatingDto {
    return {
      canEdit: v.canEdit,
      canSeeDiets: v.canSeeDiets,
      tables: v.tables.map((t) => TableDto.from(t)),
      guests: v.guests.map((g) => SeatGuestDto.from(g)),
      spaces: v.spaces,
    };
  }
}

export class SeatingPdfQueryDto {
  @ApiPropertyOptional({
    enum: ['true', 'false'],
    description: 'Con alergias y dietas: para la finca, no para enseñarlo.',
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  needs?: 'true' | 'false';
}

// ── Peticiones ───────────────────────────────────────────────────────────

export class DishInputDto {
  @ApiProperty() @IsString() @MaxLength(160) name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiProperty({ enum: DISH_COURSES })
  @IsIn(DISH_COURSES)
  course!: (typeof DISH_COURSES)[number];

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isVegetarian?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isVegan?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(14)
  @IsUUID('all', { each: true })
  allergenIds?: string[];

  @ApiPropertyOptional({
    description:
      'Confirma que la lista de alérgenos está completa, aunque esté vacía. Si la lista cambia y no se envía, el plato vuelve a estar sin revisar.',
  })
  @IsOptional()
  @IsBoolean()
  allergensReviewed?: boolean;
}

export class UpdateDishDto extends PartialType(DishInputDto) {}

export class MenuInputDto {
  @ApiProperty() @IsString() @MaxLength(160) name!: string;

  @ApiPropertyOptional({ enum: MENU_KINDS })
  @IsOptional()
  @IsIn(MENU_KINDS)
  kind?: (typeof MENU_KINDS)[number];

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerPersonCents?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Platos en orden.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsUUID('all', { each: true })
  dishIds?: string[];
}

export class UpdateMenuDto extends PartialType(MenuInputDto) {}

export class AddWeddingMenuDto extends PartialType(MenuInputDto) {
  @ApiPropertyOptional({
    description: 'Copiar este menú de la carta de la finca.',
  })
  @IsOptional()
  @IsUUID()
  fromMenuId?: string;
}

export class TableInputDto {
  @ApiProperty() @IsString() @MaxLength(80) name!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999)
  number?: number | null;

  @ApiPropertyOptional({ enum: SHAPES })
  @IsOptional()
  @IsIn(SHAPES)
  shape?: (typeof SHAPES)[number];

  @ApiProperty({ description: 'Máximo de personas.' })
  @IsInt()
  @Min(1)
  @Max(40)
  seats!: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Mínimo de personas. Solo avisa: no impide sentar a menos.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(40)
  minSeats?: number | null;

  @ApiPropertyOptional({
    description:
      'Solo se asigna la mesa: cada uno se sienta donde quiere y sus invitados no llevan número de silla.',
  })
  @IsOptional()
  @IsBoolean()
  freeSeating?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isHeadTable?: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  spaceId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-500)
  @Max(500)
  posX?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-500)
  @Max(500)
  posY?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-360)
  @Max(360)
  rotation?: number;
}

export class UpdateTableDto extends PartialType(TableInputDto) {}

export class SeatAssignmentDto {
  @ApiProperty() @IsUUID() guestId!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'null = levantar de la mesa.',
  })
  @IsOptional()
  @IsUUID()
  tableId!: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Vacío = primera silla libre.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(40)
  seatNumber?: number | null;
}

export class SeatGuestsDto {
  @ApiProperty({ type: [SeatAssignmentDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SeatAssignmentDto)
  assignments!: SeatAssignmentDto[];
}
