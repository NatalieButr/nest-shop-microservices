import { CreateOrderDto, JwtPayload, ListOrdersQuery, OrderPage, OrderView } from '@app/common';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrorResponse } from '../openapi/api-error.dto';
import { BEARER_AUTH, COOKIE_AUTH } from '../openapi/openapi';
import { OrdersClient } from './orders.client';

@ApiTags('orders')
@ApiBearerAuth(BEARER_AUTH)
@ApiCookieAuth(COOKIE_AUTH)
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing, invalid or expired token',
})
@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersClient) {}

  /**
   * Place an order. It is created as PENDING; payment happens asynchronously,
   * poll GET /orders/{id} until the status is PAID or CANCELLED.
   */
  @Post()
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid items or unknown product',
  })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateOrderDto): Promise<OrderView> {
    return this.orders.create(user.sub, dto);
  }

  /**
   * The signed-in user's orders, newest first, one page at a time (20 by default).
   * For the next page pass `nextCursor` as `cursor`.
   */
  @Get()
  @ApiBadRequestResponse({ type: ApiErrorResponse, description: 'Invalid limit or cursor' })
  findAll(@CurrentUser() user: JwtPayload, @Query() query: ListOrdersQuery): Promise<OrderPage> {
    return this.orders.findAll(user.sub, query);
  }

  /** One of the signed-in user's orders. */
  @Get(':id')
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'No such order (or it belongs to another user)',
  })
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrderView> {
    return this.orders.findOne(user.sub, id);
  }
}
