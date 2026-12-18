import { z } from 'zod';

export { entrarSchema, type EntrarDto } from '../../domain/entrada-schema';

export const idSchema = z.string().uuid().toLowerCase();
