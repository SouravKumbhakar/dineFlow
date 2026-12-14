import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type {
  AssignStaffInput,
  UpdateStaffMembershipInput,
} from '../../../../../packages/shared/src/index.ts';
import type { AuthRequest } from '../../middleware/auth.ts';
import { sendSuccess } from '../../utils/api-response.ts';
import { StaffService } from './staff.service.ts';

const membershipIdSchema = z.string().uuid('Invalid membership ID');

export class StaffController {
  private readonly service: StaffService;

  constructor(service = new StaffService()) {
    this.service = service;
  }

  list = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const items = await this.service.listStaff(req.tenant!.restaurantId);
      sendSuccess(res, items, 200);
    } catch (error) {
      next(error);
    }
  };

  assign = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as AssignStaffInput;
      const result = await this.service.assignStaff(
        req.tenant!.restaurantId,
        req.authUser!.id,
        req.tenant!.role,
        body
      );
      sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const membershipId = membershipIdSchema.parse(req.params.membershipId);
      const body = req.body as UpdateStaffMembershipInput;
      const result = await this.service.updateStaffMembership(
        req.tenant!.restaurantId,
        req.authUser!.id,
        req.tenant!.role,
        membershipId,
        body
      );
      sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  };
}
