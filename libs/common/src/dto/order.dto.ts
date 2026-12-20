import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { OrderItem } from '../contracts/events.contracts';

export enum OrderStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
}

// No price here on purpose: the client must not decide what it pays. Prices come from the catalog.
export class CreateOrderItemDto {
  @IsUUID()
  productId: string;

  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;
}

export class CreateOrderDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items: CreateOrderItemDto[];
}

// Response shapes are classes, not interfaces: the OpenAPI plugin can only document classes.
export class OrderItemView implements OrderItem {
  productId: string;
  quantity: number;
  /** Price per unit at the moment of ordering, in cents. */
  unitPrice: number;
}

export class OrderView {
  id: string;
  userId: string;
  /** PENDING until the payment result arrives (asynchronously), then PAID or CANCELLED. */
  status: OrderStatus;
  items: OrderItemView[];
  /** In cents. */
  totalAmount: number;
  /** Set when the order is CANCELLED (e.g. the payment was declined). */
  cancelReason: string | null;
  createdAt: Date;
}

/** Digital product kinds; the web app picks the card's icon and colour by category. */
export enum ProductCategory {
  GIFT_CARD = 'GIFT_CARD',
  COURSE = 'COURSE',
  LICENSE = 'LICENSE',
  TICKET = 'TICKET',
}

export class ProductView {
  id: string;
  name: string;
  category: ProductCategory;
  /** One line shown on the product card. */
  description: string;
  /** In cents. */
  price: number;
}

export const ORDERS_PAGE_SIZE = 20;

/** GET /orders: one page, newest first. */
export class ListOrdersQuery {
  /** Orders per page, 1–100. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  /** `nextCursor` of the previous page; omit for the first page. */
  @IsOptional()
  @IsUUID()
  cursor?: string;
}

export class OrderPage {
  items: OrderView[];
  /** Pass as `cursor` to get the next page; null on the last page. */
  nextCursor: string | null;
}
