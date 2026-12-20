import { Request, Response, NextFunction } from 'express';
import QuizHistory, { IQuizHistory, IConcept, IQuestion } from '../models/QuizHistory';
import ConceptProgress from '../models/ConceptProgress';
import User from '../models/User';

// Older clients send placeholder names like "Question 1 Concept"; only keep real topic names
const isRealConceptName = (name: unknown) => typeof name === 'string' && !!name.trim() && !/^Question \d+ Concept$/.test(name.trim());

// Save a new QuizHistory record when a quiz is completed
export const saveQuizHistory = async (req: Request, res: Response, next: NextFunction) => {
  console.log('[Quiz History] POST /api/quiz-history endpoint called');
  console.log('[Quiz History] Request body:', JSON.stringify(req.body, null, 2));
  
  const userId = (req.session as any)?.passport?.user;
  console.log('[Quiz History] User ID from session:', userId);
  
  if (!userId) {
    console.log('[Quiz History] No user ID found in session - returning 401');
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const { chat_id: chatId, concepts, questions } = req.body;

  if (typeof chatId !== 'string' || !chatId.trim()) {
    return res.status(400).json({ message: 'chat_id is required' });
  }

  // Validate required fields
  if (!concepts || !Array.isArray(concepts)) {
    return res.status(400).json({ message: 'Concepts array is required' });
  }

  if (!questions || !Array.isArray(questions)) {
    return res.status(400).json({ message: 'Questions array is required' });
  }

  // Validate concepts structure
  for (const concept of concepts) {
    if (!concept.conceptID || !concept.name) {
      return res.status(400).json({ message: 'Each concept must have conceptID and name' });
    }
    // Plain string only: an object here would be used as a query operator below.
    if (typeof concept.conceptID !== 'string') {
      return res.status(400).json({ message: 'conceptID must be a string' });
    }
  }

  // Validate questions structure
  for (const question of questions) {
    if (!question.questionText || !question.userAnswer || !question.correctAnswer || !question.explanation) {
      return res.status(400).json({ message: 'Each question must have questionText, userAnswer, correctAnswer, and explanation' });
    }
  }

  try {
    const chatOwner = await User.exists({ _id: userId, 'chats.chat_id': chatId });
    if (!chatOwner) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    console.log('[Quiz History] Creating new QuizHistory document...');
    const quizHistory = new QuizHistory({
      userID: userId,
      chatID: chatId,
      concepts: concepts as IConcept[],
      questions: questions as IQuestion[]
    });

    console.log('[Quiz History] QuizHistory document created, calling save()...');
    const savedQuizHistory = await quizHistory.save();
    console.log(`[Quiz History] ✅ Successfully saved quiz history for user ${userId} with ${questions.length} questions`);
    console.log('[Quiz History] Saved document ID:', savedQuizHistory._id);
    
    // Confidence is applied by answer verification; history is archival only.
    for (const concept of concepts) {
      const conceptId: unknown = concept?.conceptID;
      // Plain string only, so the request body cannot inject a query operator.
      if (typeof conceptId !== 'string' || !conceptId || !isRealConceptName(concept.name)) continue;
      try {
        await ConceptProgress.updateOne(
          { user: userId, chatId, conceptId },
          { $set: { conceptName: String(concept.name).trim() } }
        );
      } catch (error) {
        console.error('[Quiz History] ❌ Error labeling progress for concept', conceptId, error);
      }
    }

    res.status(201).json({
      message: 'Quiz history saved successfully',
      quizHistory: savedQuizHistory,
      progressRecordsCreated: 0
    });
  } catch (error) {
    console.error('[Quiz History] ❌ Error saving quiz history:', error);
    next(error);
  }
};

// Retrieve all quiz histories for a given userID
export const getUserQuizHistories = async (req: Request, res: Response, next: NextFunction) => {
  const userId = (req.session as any)?.passport?.user;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    const user = await User.findById(userId).select('chats.chat_id');
    const chatIds = user?.chats.map(chat => chat.chat_id) || [];
    const quizHistories = await QuizHistory.find({ userID: userId, chatID: { $in: chatIds },
      $or: [{ schemaVersion: { $ne: 2 } }, { status: 'completed' }] })
      .sort({ createdAt: -1 }) // Most recent first
      .exec();

    console.log(`[Quiz History] Retrieved ${quizHistories.length} quiz histories for user ${userId}`);
    
    res.status(200).json({
      message: 'Quiz histories retrieved successfully',
      count: quizHistories.length,
      quizHistories
    });
  } catch (error) {
    console.error('[Quiz History] Error retrieving quiz histories:', error);
    next(error);
  }
};

// Retrieve all histories across users (admin/debug endpoint)
export const getAllQuizHistories = async (req: Request, res: Response, next: NextFunction) => {
  const userId = (req.session as any)?.passport?.user;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    const { limit = 50, offset = 0 } = req.query;
    const pageSize = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const skip = Math.max(Number(offset) || 0, 0);
    // There is no admin role, so this only ever returns the caller's own records.
    const owner = { userID: String(typeof userId === 'object' ? userId._id : userId) };

    const quizHistories = await QuizHistory.find(owner)
      .sort({ createdAt: -1 })
      .limit(pageSize)
      .skip(skip)
      .exec();

    const totalCount = await QuizHistory.countDocuments(owner);

    console.log(`[Quiz History] Retrieved ${quizHistories.length} quiz histories`);
    
    res.status(200).json({
      message: 'All quiz histories retrieved successfully',
      count: quizHistories.length,
      totalCount,
      quizHistories
    });
  } catch (error) {
    console.error('[Quiz History] Error retrieving all quiz histories:', error);
    next(error);
  }
};

// Get a specific quiz history by ID
export const getQuizHistoryById = async (req: Request, res: Response, next: NextFunction) => {
  const userId = (req.session as any)?.passport?.user;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const { id } = req.params;

  try {
    const quizHistory = await QuizHistory.findById(id);
    
    if (!quizHistory) {
      return res.status(404).json({ message: 'Quiz history not found' });
    }

    // Check if the user owns this quiz history
    if (quizHistory.userID !== userId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    console.log(`[Quiz History] Retrieved quiz history ${id} for user ${userId}`);
    
    res.status(200).json({
      message: 'Quiz history retrieved successfully',
      quizHistory
    });
  } catch (error) {
    console.error('[Quiz History] Error retrieving quiz history by ID:', error);
    next(error);
  }
};

// Kept for API compatibility; quiz history must never replay confidence updates.
export const processAllQuizHistory = async (req: Request, res: Response, next: NextFunction) => {
  const userId = (req.session as any)?.passport?.user;
  
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    res.status(200).json({
      message: 'Quiz history is archival and is not replayed into confidence scores',
      quizHistoriesProcessed: 0,
      progressRecordsCreated: 0,
      progressRecordsUpdated: 0
    });
  } catch (error) {
    next(error);
  }
};
