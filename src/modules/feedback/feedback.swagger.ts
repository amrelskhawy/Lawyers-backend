/**
 * @swagger
 * components:
 *   schemas:
 *     Feedback:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         name:
 *           type: string
 *         message:
 *           type: string
 *         rating:
 *           type: integer
 *           nullable: true
 *         status:
 *           type: string
 *           enum: [PENDING, APPROVED, REJECTED]
 *         createdAt:
 *           type: string
 *           format: date-time
 *
 * /public/feedback:
 *   post:
 *     summary: Submit customer feedback (no login required)
 *     tags: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, phone, message]
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *               phone:
 *                 type: string
 *               message:
 *                 type: string
 *               rating:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *     responses:
 *       201:
 *         description: Feedback submitted, pending admin approval
 *       400:
 *         description: Validation error
 *   get:
 *     summary: List approved feedback for the public homepage
 *     tags: []
 *     responses:
 *       200:
 *         description: Approved feedback retrieved successfully
 *
 * /feedback:
 *   get:
 *     summary: List all feedback (admin/moderator)
 *     tags: []
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING, APPROVED, REJECTED]
 *     responses:
 *       200:
 *         description: Feedback retrieved successfully
 *
 * /feedback/{id}/approve:
 *   patch:
 *     summary: Approve a feedback entry so it becomes publicly visible
 *     tags: []
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Feedback approved
 *
 * /feedback/{id}/reject:
 *   patch:
 *     summary: Reject a feedback entry
 *     tags: []
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Feedback rejected
 */
