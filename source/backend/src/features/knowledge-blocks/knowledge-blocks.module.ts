import { Module } from '@nestjs/common';
import { KnowledgeBlocksController } from './knowledge-blocks.controller.js';
import { KnowledgeBlocksService } from './knowledge-blocks.service.js';

@Module({
  controllers: [KnowledgeBlocksController],
  providers: [KnowledgeBlocksService],
  exports: [KnowledgeBlocksService],
})
export class KnowledgeBlocksModule {}
