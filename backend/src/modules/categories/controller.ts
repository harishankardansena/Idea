import { Request, Response } from 'express';
import { PricingType } from '@chs/shared';
import * as catalogService from './service';

export async function listActiveCategoriesHandler(_req: Request, res: Response): Promise<void> {
  const categories = await catalogService.listActiveCategories();
  res.status(200).json({ success: true, data: categories });
}

export async function listAllCategoriesHandler(_req: Request, res: Response): Promise<void> {
  const categories = await catalogService.listAllCategories();
  res.status(200).json({ success: true, data: categories });
}

export async function createCategoryHandler(req: Request, res: Response): Promise<void> {
  const category = await catalogService.createCategory(req.body);
  res.status(201).json({ success: true, data: category });
}

export async function updateCategoryHandler(req: Request, res: Response): Promise<void> {
  const category = await catalogService.updateCategory(req.params.id, req.body);
  res.status(200).json({ success: true, data: category });
}

export async function deleteCategoryHandler(req: Request, res: Response): Promise<void> {
  const category = await catalogService.deleteCategory(req.params.id);
  res.status(200).json({ success: true, data: category });
}

export async function listActiveServicesHandler(req: Request, res: Response): Promise<void> {
  const services = await catalogService.listActiveServices({
    categoryId: req.query.categoryId as string | undefined,
    pricingType: req.query.pricingType as PricingType | undefined,
  });
  res.status(200).json({ success: true, data: services });
}

export async function listAllServicesHandler(req: Request, res: Response): Promise<void> {
  const services = await catalogService.listAllServices({
    categoryId: req.query.categoryId as string | undefined,
    pricingType: req.query.pricingType as PricingType | undefined,
  });
  res.status(200).json({ success: true, data: services });
}

export async function createServiceHandler(req: Request, res: Response): Promise<void> {
  const service = await catalogService.createService(req.body);
  res.status(201).json({ success: true, data: service });
}

export async function updateServiceHandler(req: Request, res: Response): Promise<void> {
  const service = await catalogService.updateService(req.params.id, req.body);
  res.status(200).json({ success: true, data: service });
}

export async function deleteServiceHandler(req: Request, res: Response): Promise<void> {
  const service = await catalogService.deleteService(req.params.id);
  res.status(200).json({ success: true, data: service });
}
