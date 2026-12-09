import { ProductView } from '@app/common';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Product } from './product.entity';

@Injectable()
export class ProductsService {
  constructor(@InjectRepository(Product) private readonly products: Repository<Product>) {}

  findAll(): Promise<ProductView[]> {
    return this.products.find({ order: { name: 'ASC' } });
  }

  /** Returns only the products that exist; missing ids are simply absent from the result. */
  findByIds(ids: string[]): Promise<Product[]> {
    return ids.length ? this.products.findBy({ id: In(ids) }) : Promise.resolve([]);
  }
}
