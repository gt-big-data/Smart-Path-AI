import { Router, RequestHandler } from 'express';
import { viewGraph, generateQuestionsWithAnswers, verifyAnswer, generateConversationResponse, getUserProfile, getNodeMetadata, searchGraph, semanticSearchGraph, clarifyQuizQuestion } from '../controllers/graphController';

import { requireAuth } from '../utils/requireAuth';

const router = Router();

router.get('/view-graph', requireAuth, viewGraph as RequestHandler);
router.get('/node-metadata', requireAuth, getNodeMetadata as RequestHandler);
router.get('/generate-questions-with-answers', generateQuestionsWithAnswers as RequestHandler);
router.post('/verify-answer', verifyAnswer as RequestHandler);
router.post('/generate-conversation-response', requireAuth, generateConversationResponse as RequestHandler);
router.post('/clarify-quiz-question', clarifyQuizQuestion as RequestHandler);
router.get('/user/profile', getUserProfile as RequestHandler);
router.get('/search-graph', requireAuth, searchGraph as RequestHandler);
router.get('/semantic-search-graph', requireAuth, semanticSearchGraph as RequestHandler);

export default router;