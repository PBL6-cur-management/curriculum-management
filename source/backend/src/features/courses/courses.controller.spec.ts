import { describe, expect, it, vi } from 'vitest';
import { AccessContext } from '../../shared/authz/access-context.js';
import type { CourseLecturersService } from './course-lecturers.service.js';
import { CoursesController } from './courses.controller.js';
import type { CoursesService } from './courses.service.js';

describe('CoursesController.lecturerCandidates', () => {
  it.each(['R4', 'R1'])(
    'forwards the course, search, and %s access context',
    async (role) => {
      const candidates = [
        {
          id: 'lecturer',
          userCode: 'GV01',
          fullName: 'Lecturer',
          username: 'lecturer',
          email: null,
          orgUnit: null,
        },
      ];
      const courseLecturers = {
        searchCandidates: vi.fn().mockResolvedValue(candidates),
      };
      const controller = new CoursesController(
        {} as CoursesService,
        courseLecturers as unknown as CourseLecturersService,
      );
      const access = new AccessContext('manager', [], role);

      await expect(
        controller.lecturerCandidates('course', 'lecturer', access),
      ).resolves.toEqual(candidates);
      expect(courseLecturers.searchCandidates).toHaveBeenCalledWith(
        'course',
        'lecturer',
        access,
      );
    },
  );
});
