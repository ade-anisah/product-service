import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { ProductResponseDto } from './dto/product-response.dto';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { plainToInstance } from 'class-transformer';

export interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  description?: string;
  category?: string;
  createdBy?: number;
  createdAt: Date;
}

@Injectable()
export class ProductsService {
  private products: Product[] = [
    {
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15000000,
      stock: 10,
      description: 'Laptop gaming',
      category: 'electronics',
      createdAt: new Date(),
    },
  ];

  private nextId = 2;

    // Alamat User Service (port 3001)
  private readonly userServiceUrl = 'http://localhost:3001';

  private async validateUser(userId: number): Promise<void> {
    const response = await fetch(`${this.userServiceUrl}/users/${userId}`).catch(() => null);

    if (!response) {
      throw new ServiceUnavailableException('User Service tidak dapat dihubungi');
    }
    if (response.status === 404) {
      throw new BadRequestException(`User dengan ID ${userId} tidak ditemukan di User Service`);
    }
    if (!response.ok) {
      throw new ServiceUnavailableException('User Service mengembalikan respons yang tidak terduga');
    }
  }

  async findAll(query: QueryProductDto = {}): Promise<ProductResponseDto[]> {
    const { category, minPrice } = query;
    return this.products
      .filter(p => !category || p.category?.toLowerCase() === category.toLowerCase())
      .filter(p => minPrice === undefined || p.price >= minPrice)
      .map(p =>
        plainToInstance(ProductResponseDto, p, { excludeExtraneousValues: true })
      );
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    const product = this.products.find(p => p.id === id);
    if (!product) {
      throw new ResourceNotFoundException('Produk', id);
    }
    return plainToInstance(ProductResponseDto, product, { excludeExtraneousValues: true });
  }

  async create(createProductDto: CreateProductDto): Promise<ProductResponseDto> {
    const slugUsed = this.products.some(p => p.slug === createProductDto.slug);
    if (slugUsed) {
      throw new ConflictException(`Slug '${createProductDto.slug}' sudah digunakan`);
    }

    if (createProductDto.createdBy !== undefined) {
      await this.validateUser(createProductDto.createdBy);
    }

    const product: Product = {
      id: this.nextId++,
      ...createProductDto,
      createdAt: new Date(),
    };
    this.products.push(product);
    return plainToInstance(ProductResponseDto, product, { excludeExtraneousValues: true });
  }

  async update(id: number, updateProductDto: UpdateProductDto): Promise<ProductResponseDto> {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) {
      throw new ResourceNotFoundException('Produk', id);
    }

    if (updateProductDto.slug) {
      const slugUsed = this.products.some(
        p => p.slug === updateProductDto.slug && p.id !== id,
      );
      if (slugUsed) {
        throw new ConflictException(`Slug '${updateProductDto.slug}' sudah digunakan`);
      }
    }

    this.products[index] = { ...this.products[index], ...updateProductDto };
    return plainToInstance(ProductResponseDto, this.products[index], {
      excludeExtraneousValues: true
    });
  }

  async remove(id: number): Promise<void> {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) {
      throw new ResourceNotFoundException('Produk', id);
    }
    this.products.splice(index, 1);
  }
}