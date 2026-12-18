import { IsInt, IsPositive } from 'class-validator';

export class ReduceStockDto {
  @IsInt()
  @IsPositive()
  readonly quantity: number;
}