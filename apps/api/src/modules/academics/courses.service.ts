import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { ListCoursesQueryDto } from './dto/list-academics-query.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

function formatCourse<
  T extends { defaultFee: unknown; registrationFee: unknown },
>(course: T) {
  return {
    ...course,
    defaultFee: Number(course.defaultFee),
    registrationFee: Number(course.registrationFee),
  };
}

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(actor: AuthenticatedUser, query?: ListCoursesQueryDto) {
    const search = query?.search?.trim();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const courses = await tx.course.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(query?.status ? { status: query.status } : {}),
            ...(search
              ? {
                  OR: [
                    { code: { contains: search, mode: 'insensitive' } },
                    { name: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
          include: {
            batches: {
              select: {
                id: true,
                _count: { select: { enrollments: true } },
              },
            },
          },
        });

        return courses.map(({ batches, ...c }) => ({
          ...formatCourse(c),
          batchCount: batches.length,
          enrolledCount: batches.reduce(
            (sum, b) => sum + b._count.enrollments,
            0,
          ),
        }));
      },
    );
  }

  async getOne(actor: AuthenticatedUser, courseId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const course = await tx.course.findFirst({
          where: { id: courseId, tenantId: actor.tenantId },
          include: {
            batches: {
              orderBy: { startDate: 'desc' },
              select: {
                id: true,
                code: true,
                name: true,
                timingLabel: true,
                daysOfWeek: true,
                startDate: true,
                endDate: true,
                capacity: true,
                status: true,
                branch: { select: { id: true, code: true, name: true } },
                _count: { select: { enrollments: true } },
              },
            },
          },
        });
        if (!course) {
          throw new NotFoundException('Course not found');
        }
        return formatCourse(course);
      },
    );
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateCourseDto,
    ipAddress?: string,
  ) {
    if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can create global courses and fee structures',
      );
    }

    const code = dto.code.trim().toUpperCase();
    const name = dto.name.trim();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const dup = await tx.course.findFirst({
          where: {
            tenantId: actor.tenantId,
            OR: [
              { code },
              { name: { equals: name, mode: 'insensitive' } },
            ],
          },
          select: { id: true, code: true },
        });
        if (dup) {
          throw new ConflictException(
            dup.code === code
              ? `Course code "${code}" already exists`
              : `Course name "${name}" already exists`,
          );
        }

        const syllabusJson = (dto.syllabus ?? []).map((item) => ({
          title: item.title.trim(),
          hours: item.hours,
          topics: item.topics.map((t) => t.trim()).filter(Boolean),
        })) as unknown as Prisma.InputJsonValue;

        const created = await tx.course.create({
          data: {
            tenantId: actor.tenantId,
            code,
            name,
            description: dto.description?.trim() || null,
            durationLabel: dto.durationLabel.trim(),
            durationHours: dto.durationHours ?? 0,
            syllabus: syllabusJson,
            defaultFee: dto.defaultFee,
            registrationFee: dto.registrationFee ?? 0,
            status: dto.status ?? 'ACTIVE',
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: actor.branchId,
          actorUserId: actor.userId,
          action: 'COURSE_CREATED',
          resourceType: 'course',
          resourceId: created.id,
          metadata: {
            code: created.code,
            name: created.name,
            defaultFee: Number(created.defaultFee),
          },
          ipAddress,
        });

        return {
          ...formatCourse(created),
          batchCount: 0,
          enrolledCount: 0,
        };
      },
    );
  }

  async update(
    actor: AuthenticatedUser,
    courseId: string,
    dto: UpdateCourseDto,
    ipAddress?: string,
  ) {
    if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can edit global courses and fee structures',
      );
    }

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.course.findFirst({
          where: { id: courseId, tenantId: actor.tenantId },
        });
        if (!existing) {
          throw new NotFoundException('Course not found');
        }

        if (dto.name !== undefined) {
          const trimmedName = dto.name.trim();
          const dupName = await tx.course.findFirst({
            where: {
              tenantId: actor.tenantId,
              id: { not: existing.id },
              name: { equals: trimmedName, mode: 'insensitive' },
            },
            select: { id: true },
          });
          if (dupName) {
            throw new ConflictException(
              `Course name "${trimmedName}" already exists`,
            );
          }
        }

        const syllabusJson =
          dto.syllabus !== undefined
            ? ((dto.syllabus ?? []).map((item) => ({
                title: item.title.trim(),
                hours: item.hours,
                topics: item.topics.map((t) => t.trim()).filter(Boolean),
              })) as unknown as Prisma.InputJsonValue)
            : undefined;

        const updated = await tx.course.update({
          where: { id: existing.id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description.trim() || null }
              : {}),
            ...(dto.durationLabel !== undefined
              ? { durationLabel: dto.durationLabel.trim() }
              : {}),
            ...(dto.durationHours !== undefined
              ? { durationHours: dto.durationHours }
              : {}),
            ...(syllabusJson !== undefined ? { syllabus: syllabusJson } : {}),
            ...(dto.defaultFee !== undefined
              ? { defaultFee: dto.defaultFee }
              : {}),
            ...(dto.registrationFee !== undefined
              ? { registrationFee: dto.registrationFee }
              : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: actor.branchId,
          actorUserId: actor.userId,
          action: 'COURSE_UPDATED',
          resourceType: 'course',
          resourceId: updated.id,
          metadata: {
            code: updated.code,
            status: updated.status,
            defaultFee: Number(updated.defaultFee),
          },
          ipAddress,
        });

        return formatCourse(updated);
      },
    );
  }
}
