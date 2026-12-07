import { ProductView } from '@app/common';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Product } from './product.entity';
import { PRODUCT_SEED } from './products.seed';

@Injectable()
export class ProductsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ProductsService.name);

  constructor(@InjectRepository(Product) private readonly products: Repository<Product>) {}

  async onApplicationBootstrap() {
    if ((await this.products.count()) === 0) {
      await this.products.insert(PRODUCT_SEED);
      this.logger.log(`Seeded ${PRODUCT_SEED.length} products`);
    }
  }

  findAll(): Promise<ProductView[]> {
    return this.products.find({ order: { name: 'ASC' } });
  }

  /** Returns only the products that exist; missing ids are simply absent from the result. */
  findByIds(ids: string[]): Promise<Product[]> {
    return ids.length ? this.products.findBy({ id: In(ids) }) : Promise.resolve([]);
  }
}
