import type { NextFunction, Response } from 'express';
import type { UpdateProfileInput } from '../../../../../packages/shared/src/index.ts';
import type { AuthRequest } from '../../middleware/auth.ts';
import { sendSuccess } from '../../utils/api-response.ts';
import { AuthService } from './auth.service.ts';

export class AuthController {
  private readonly service: AuthService;

  constructor(service = new AuthService()) {
    this.service = service;
  }

  getMe = (req: AuthRequest, res: Response): void => {
    const session = this.service.buildSessionDto({
      user: req.authUser!,
      memberships: req.memberships ?? [],
    });
    sendSuccess(res, session, 200);
  };

  syncSession = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const ctx = {
        user: req.authUser!,
        memberships: req.memberships ?? [],
      };
      await this.service.recordLoginAudit(ctx, req.ip, req.get('user-agent'));
      sendSuccess(res, this.service.buildSessionDto(ctx), 200);
    } catch (error) {
      next(error);
    }
  };

  updateMe = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as UpdateProfileInput;
      const updated = await this.service.updateProfile(
        req.authUser!.id,
        body.displayName,
        body.phone
      );
      sendSuccess(res, updated, 200);
    } catch (error) {
      next(error);
    }
  };
}
