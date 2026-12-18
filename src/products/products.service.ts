import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { ProductResponseDto } from './dto/product-response.dto';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { UserClientService } from '../user-client/user-client.service';
import { plainToInstance } from 'class-transformer';

export interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  description?: string;
  category?: string;
  createdBy: number;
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
      createdBy: 1,
      createdAt: new Date(),
    },
  ];
  private nextId = 2;

  constructor(private readonly userClientService: UserClientService) {}

  async findAll(query: QueryProductDto = {}): Promise<ProductResponseDto[]> {
    const { category, minPrice } = query;
    return this.products
      .filter(p => !category || p.category?.toLowerCase() === category.toLowerCase())
      .filter(p => minPrice === undefined || p.price >= minPrice)
      .map(p =>
        plainToInstance(ProductResponseDto, p, { excludeExtraneousValues: true }),
      );
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    const product = this.products.find(p => p.id === id);
    if (!product) {
      throw new ResourceNotFoundException('Produk', id);
    }
    return plainToInstance(ProductResponseDto, product, { excludeExtraneousValues: true });
  }

  async findOneWithCreator(id: number) {
    const product = this.products.find(p => p.id === id);
    if (!product) {
      throw new ResourceNotFoundException('Produk', id);
    }

    // Ambil detail pembuat dari User Service (komunikasi HTTP)
    const creator = await this.userClientService.findUserById(product.createdBy);

    return {
      ...plainToInstance(ProductResponseDto, product, { excludeExtraneousValues: true }),
      creator,
    };
  }

  async create(createProductDto: CreateProductDto): Promise<ProductResponseDto> {
    const slugUsed = this.products.some(p => p.slug === createProductDto.slug);
    if (slugUsed) {
      throw new ConflictException(`Slug '${createProductDto.slug}' sudah digunakan`);
    }

    // Validasi user via User Service (komunikasi HTTP)
    const userExists = await this.userClientService.validateUserExists(
      createProductDto.createdBy,
    );
    if (!userExists) {
      throw new BadRequestException(
        `User dengan ID ${createProductDto.createdBy} tidak ditemukan`,
      );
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
      excludeExtraneousValues: true,
    });
  }

  async reduceStock(id: number, quantity: number): Promise<ProductResponseDto> {
    const product = this.products.find(p => p.id === id);
    if (!product) {
      throw new ResourceNotFoundException('Produk', id);
    }
    if (product.stock < quantity) {
      throw new BadRequestException(
        `Stok produk tidak cukup. Tersedia ${product.stock}, diminta ${quantity}`,
      );
    }

    product.stock -= quantity;
    return plainToInstance(ProductResponseDto, product, { excludeExtraneousValues: true });
  }

  async remove(id: number): Promise<void> {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) {
      throw new ResourceNotFoundException('Produk', id);
    }
    this.products.splice(index, 1);
  }
}