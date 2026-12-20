import {
  CreateOrderDto,
  ListOrdersQuery,
  OrderPage,
  OrderView,
  ProductView,
  USER_ID_HEADER,
} from '@app/common';
import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DownstreamClient } from '../common/downstream-client';

@Injectable()
export class OrdersClient extends DownstreamClient {
  constructor(http: HttpService, config: ConfigService) {
    super(
      http,
      config.get<string>('ORDERS_SERVICE_URL', 'http://localhost:3002'),
      'orders-service',
    );
  }

  findProducts() {
    return this.request<ProductView[]>('GET', '/products');
  }

  create(userId: string, dto: CreateOrderDto) {
    return this.request<OrderView>('POST', '/orders', { data: dto, headers: this.asUser(userId) });
  }

  findAll(userId: string, query: ListOrdersQuery) {
    const params = new URLSearchParams();
    if (query.limit) params.set('limit', String(query.limit));
    if (query.cursor) params.set('cursor', query.cursor);
    const search = params.size ? `?${params.toString()}` : '';
    return this.request<OrderPage>('GET', `/orders${search}`, { headers: this.asUser(userId) });
  }

  findOne(userId: string, id: string) {
    return this.request<OrderView>('GET', `/orders/${id}`, { headers: this.asUser(userId) });
  }

  private asUser(userId: string) {
    return { [USER_ID_HEADER]: userId };
  }
}
