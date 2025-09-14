import { Request, Response } from "express";
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";
import { not } from "joi";
import GlobalSocketServer from "../../socket/GlobalSocketServer";
import { isBefore, parseISO, set } from "date-fns";
import { TTask, TTaskNote } from "../../types";

class TaskController extends AdminController {
  public createOrUpdateMonthlyNote = async (req: Request, res: Response) => {
    try {
      const data: TTaskNote = req.body;

      if (!data.user_id) {
        this.sendError(res, { message: "User ID is required." }, 400);
        return;
      }

      //check if user_id, domain, month, year already have in db so just update it
      const existingNote = await prisma.monthly_Note.findFirst({
        where: {
          user_id: data.user_id,
          domain: data.domain,
          month: data.month,
          year: data.year,
        },
      });

      if (existingNote) {
        await prisma.monthly_Note.update({
          where: {
            id: existingNote.id,
            domain: existingNote.domain,
            user_id: existingNote.user_id,
          },
          data: {
            content: data.content,
          },
        });
        this.sendResponse(res, {
          message: "Monthly note updated successfully.",
        });
        return;
      }

      await prisma.monthly_Note.create({
        data: {
          content: data.content,
          user_id: data.user_id,
          domain: data.domain,
          month: data.month,
          year: data.year,
        },
      });

      this.sendResponse(
        res,
        {
          message: "Monthly note created successfully.",
        },
        201
      );
    } catch (err) {
      this.sendError(res, err);
    }
  };

  public getMonthlyNote = async (req: Request, res: Response) => {
    try {
      const { user_id, domain, month, year } = req.query;

      if (!user_id || !domain || !month || !year) {
        this.sendError(
          res,
          { message: "All query parameters are required." },
          400
        );
        return;
      }

      const note = await prisma.monthly_Note.findFirst({
        where: {
          user_id: Number(user_id),
          domain: domain as string,
          month: Number(month),
          year: Number(year),
        },
        select: {
          id: true,
          user_id: true,
          domain: true,
          month: true,
          year: true,
          content: true,
        },
      });

      if (!note) {
        this.sendResponse(res, {
          note: null,
          message: "No monthly note found.",
        });
        // this.sendError(res, { message: "Monthly note not found." }, 404);
        return;
      }

      this.sendResponse(res, note);
    } catch (error) {
      this.sendError(res, error);
    }
  };

  //board
  public createBoard = async (req: Request, res: Response) => {
    try {
      const { user_id, name, color, domain } = req.body;

      if (!user_id || !name || !color || !domain) {
        this.sendError(
          res,
          { message: "User ID, name, color, and domain are required." },
          400
        );
        return;
      }

      // check duplicate name
      const exists = await prisma.board_Column.findFirst({
        where: { user_id, domain, name },
      });

      if (exists) {
        this.sendError(
          res,
          { message: "Board column name already exists." },
          409
        );
        return;
      }

      // find the current max position
      const lastBoard = await prisma.board_Column.findFirst({
        where: { user_id, domain },
        orderBy: { position: "desc" },
      });

      const newPosition = lastBoard ? lastBoard.position + 1 : 0;

      const newBoard = await prisma.board_Column.create({
        data: {
          user_id,
          domain,
          name,
          color,
          position: newPosition,
        },
      });

      this.sendResponse(
        res,
        {
          message: "Board column created successfully.",
        },
        201
      );
    } catch (error) {
      this.sendError(res, error);
    }
  };

  public getBoard = async (req: Request, res: Response) => {
    try {
      const { user_id, domain } = req.query;

      if (!user_id || !domain) {
        this.sendError(
          res,
          { message: "User ID and domain are required." },
          400
        );
        return;
      }

      const boards = await prisma.board_Column.findMany({
        where: { user_id: Number(user_id), domain: domain as string },
        orderBy: { position: "asc" },
        select: {
          id: true,
          user_id: true,
          domain: true,
          name: true,
          color: true,
          position: true,
        },
      });

      this.sendResponse(res, boards);
    } catch (error) {
      this.sendError(res, error);
    }
  };

  public updateBoard = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { user_id, name, color, domain } = req.body;

      if (!id || !user_id || !domain) {
        this.sendError(
          res,
          { message: "ID, user ID, and domain are required." },
          400
        );
        return;
      }

      const board = await prisma.board_Column.findFirst({
        where: { id, user_id, domain },
      });

      if (!board) {
        this.sendError(res, { message: "Board column not found." }, 404);
        return;
      }

      // If user tries to update name → check duplicates
      if (name) {
        const nameExists = await prisma.board_Column.findFirst({
          where: { user_id, domain, name, NOT: { id } }, // exclude current board
        });

        if (nameExists) {
          this.sendError(
            res,
            { message: "Board column name already exists." },
            409
          );
          return;
        }
      }

      // Build update payload dynamically
      const updateData: any = {};
      if (name !== undefined) updateData.name = name;
      if (color !== undefined) updateData.color = color;

      await prisma.board_Column.update({
        where: { id, user_id, domain },
        data: updateData,
      });

      this.sendResponse(res, {
        message: "Board column updated successfully.",
      });
    } catch (error) {
      this.sendError(res, error);
    }
  };

  public updatePositionBoard = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const { user_id, domain, position } = req.body;

      if (!id || !user_id || !domain || position === undefined) {
        this.sendError(
          res,
          { message: "ID, user ID, domain, and position are required." },
          400
        );
        return;
      }

      const board = await prisma.board_Column.findFirst({
        where: { id, user_id, domain },
      });

      if (!board) {
        this.sendError(res, { message: "Board column not found." }, 404);
        return;
      }

      await prisma.board_Column.update({
        where: { id, user_id, domain },
        data: {
          position,
        },
      });

      this.sendResponse(
        res,
        {
          message: "Board column position updated successfully.",
        },
        201
      );
    } catch (error) {
      this.sendError(res, error);
    }
  };

  public deleteBoard = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { user_id, domain } = req.body;

      if (!id || !user_id || !domain) {
        this.sendError(
          res,
          { message: "ID, user ID, and domain are required." },
          400
        );
        return;
      }

      const board = await prisma.board_Column.findFirst({
        where: { id, user_id, domain },
      });

      if (!board) {
        this.sendError(res, { message: "Board column not found." }, 404);
        return;
      }

      // Check if there are tasks assigned to this board column
      const tasksInBoard = await prisma.tasks.findFirst({
        where: {
          boardColumnId: id,
          domain: domain,
        },
      });

      if (tasksInBoard) {
        this.sendError(
          res,
          {
            message:
              "This category cannot be deleted while tasks are still assigned. Please move or delete the tasks first.",
          },
          409
        );
        return;
      }

      await prisma.board_Column.delete({
        where: { id, user_id, domain },
      });

      this.sendResponse(res, { message: "Board column deleted successfully." });
    } catch (error) {
      this.sendError(res, error);
    }
  };
  //task

  public createTask = async (req: Request, res: Response) => {
    const {
      user_id,
      domain,
      boardColumnId,
      title,
      description,
      due_date,
      time,
      assignee_id,
      collaborators,
    } = req.body;

    if (!user_id || !boardColumnId || !title) {
      this.sendError(
        res,
        { message: "User ID, Board Column ID, and Title are required." },
        400
      );
      return;
    }

    let assignee_domain = null;
    if (assignee_id) {
      assignee_domain = await prisma.users.findUnique({
        where: { id: assignee_id },
        select: { domain: true },
      });
      if (!assignee_domain) {
        this.sendError(res, { message: "Assignee not found." }, 404);
        return;
      }
      assignee_domain = assignee_domain.domain;
    }

    const newTask = {
      user_id,
      domain,
      boardColumnId,
      title,
      description,
      due_date,
      time,
      assignee_id,
      assignee_domain,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Save the new task to the database
    const task = await prisma.tasks.create({ data: newTask });

    //create collaborator
    if (collaborators && collaborators.length > 0) {
      const collaboratorData = collaborators.map((collaborator: any) => ({
        task_id: task.id,
        user_id: collaborator.id,
        domain: collaborator.domain,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }));

      await prisma.task_Collaborators.createMany({
        data: collaboratorData,
      });
    }

    // create task status collaborator include: owner of the task, assignee, and collaborators
    // first time status is "active"
    const taskStatusCollaborators = [];

    // Add task owner
    taskStatusCollaborators.push({
      task_id: task.id,
      user_id: user_id,
      domain: domain,
      status: "active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Add assignee if exists and is different from owner
    if (assignee_id && assignee_id !== user_id) {
      taskStatusCollaborators.push({
        task_id: task.id,
        user_id: assignee_id,
        domain: assignee_domain,
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    // Add collaborators if they exist and are not already included
    if (collaborators && collaborators.length > 0) {
      const existingUserIds = new Set([user_id, assignee_id].filter(Boolean));

      collaborators.forEach((collaborator: any) => {
        if (!existingUserIds.has(collaborator.id)) {
          taskStatusCollaborators.push({
            task_id: task.id,
            user_id: collaborator.id,
            domain: collaborator.domain,
            status: "active",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      });
    }

    // Create all task status collaborators at once
    if (taskStatusCollaborators.length > 0) {
      await prisma.task_Status_Collaborators.createMany({
        data: taskStatusCollaborators,
      });
    }

    this.sendResponse(res, { message: "Task created successfully." }, 201);
  };

  public getTasks = async (req: Request, res: Response) => {
    try {
      const { user_id, domain } = req.query;
      if (!user_id || !domain) {
        this.sendError(
          res,
          { message: "User ID and Domain are required." },
          400
        );
        return;
      }

      const tasks = await prisma.tasks.findMany({
        where: {
          domain: domain as string,
          OR: [
            // Tasks created by the user
            { user_id: Number(user_id) },
            // Tasks where user is assigned
            { assignee_id: Number(user_id) },
            // Tasks where user is a collaborator
            {
              task_collaborators: {
                some: {
                  user_id: Number(user_id),
                  domain: domain as string,
                },
              },
            },
          ],
        },
        select: {
          id: true,
          user_id: true,
          domain: true,
          title: true,
          description: true,
          task_status_collaborators: {
            where: {
              user_id: Number(user_id),
              domain: domain as string,
            },
            select: {
              user_id: true,
              domain: true,
              status: true,
            },
          },
          boardColumn: {
            select: {
              id: true,
              name: true,
              color: true,
            },
          },
          due_date: true,
          time: true,
          assignee: {
            select: {
              id: true,
              domain: true,
              name: true,
              avatar_url: true,
            },
          },
          task_collaborators: {
            select: {
              id: true,
              domain: true,
              user_id: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  avatar_url: true,
                },
              },
            },
          },
        },
      });

      this.sendResponse(res, tasks);
    } catch (error) {
      this.sendError(res, error);
    }
  };

  public updateTask = async (req: Request, res: Response) => {
    try {
      const taskId = Number(req.params.id);

      const {
        user_id,
        domain,
        title,
        description,
        due_date,
        time,
        boardColumnId,
        assignee_id,
        collaborators,
      } = req.body;

      if (!taskId || !title) {
        this.sendError(
          res,
          { message: "Task ID and Title are required." },
          400
        );
        return;
      }

      let assignee = null;
      if (assignee_id) {
        assignee = await prisma.users.findUnique({
          where: { id: assignee_id },
          select: { domain: true },
        });
        if (!assignee) {
          this.sendError(res, { message: "Assignee not found." }, 404);
          return;
        }
        assignee = assignee.domain;
      }

      // Check if user has permission to update this task
      const task = await prisma.tasks.findFirst({
        where: {
          id: taskId,
          domain: domain,
          OR: [
            // Task owner
            { user_id: user_id },
            // Task assignee
            { assignee_id: user_id, assignee_domain: domain },
            // Task collaborator
            {
              task_collaborators: {
                some: {
                  user_id: user_id,
                  domain: domain,
                },
              },
            },
          ],
        },
        include: {
          task_collaborators: {
            select: {
              user_id: true,
              domain: true,
            },
          },
        },
      });
      if (!task) {
        this.sendError(res, { message: "Task not found." }, 404);
        return;
      }

      // Use transaction for atomicity and better performance
      await prisma.$transaction(async (tx) => {
        // Update task
        const updatedTask = {
          title,
          description,
          due_date,
          time,
          boardColumnId,
          assignee_id,
          assignee_domain: assignee,
          updatedAt: new Date().toISOString(),
        };

        // Only include boardColumnId if it's not null or undefined
        if (boardColumnId === null || boardColumnId === undefined) {
          updatedTask.boardColumnId = task.boardColumnId;
        }

        await tx.tasks.update({
          where: { id: taskId, domain: domain },
          data: updatedTask,
        });

        // Handle collaborators efficiently
        if (collaborators && Array.isArray(collaborators)) {
          // Get existing collaborators
          const existingCollaborators = await tx.task_Collaborators.findMany({
            where: { task_id: taskId },
            select: { user_id: true, domain: true },
          });

          // Create sets for efficient comparison
          const existingSet = new Set(
            existingCollaborators.map((c) => `${c.user_id}-${c.domain}`)
          );
          const newSet = new Set(
            collaborators.map((c: any) => `${c.user_id}-${c.domain}`)
          );

          // Find collaborators to delete
          const toDelete = existingCollaborators.filter(
            (c) => !newSet.has(`${c.user_id}-${c.domain}`)
          );

          // Find collaborators to add
          const toAdd = collaborators.filter(
            (c: any) => !existingSet.has(`${c.user_id}-${c.domain}`)
          );

          // Delete removed collaborators
          if (toDelete.length > 0) {
            await tx.task_Collaborators.deleteMany({
              where: {
                task_id: taskId,
                OR: toDelete.map((c) => ({
                  user_id: c.user_id,
                  domain: c.domain,
                })),
              },
            });
          }

          // Add new collaborators
          if (toAdd.length > 0) {
            const collaboratorData = toAdd.map((collaborator: any) => ({
              task_id: taskId,
              user_id: collaborator.id,
              domain: collaborator.domain,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }));

            await tx.task_Collaborators.createMany({
              data: collaboratorData,
            });
          }
        }

        // Update task_status_collaborators
        // Get existing task status collaborators
        const existingStatusCollaborators =
          await tx.task_Status_Collaborators.findMany({
            where: { task_id: taskId },
            select: { user_id: true, domain: true },
          });

        // Create a set of existing status collaborators for efficient lookup
        const existingStatusSet = new Set(
          existingStatusCollaborators.map((c) => `${c.user_id}-${c.domain}`)
        );

        // Collect all users who should have task status (owner, assignee, collaborators)
        const usersToHaveStatus = [];

        // 1. Always keep the task owner
        usersToHaveStatus.push({
          user_id: task.user_id,
          domain: task.domain,
        });

        // 2. Add assignee if exists and is different from owner
        if (assignee_id && assignee_id !== task.user_id) {
          usersToHaveStatus.push({
            user_id: assignee_id,
            domain: assignee,
          });
        }

        // 3. Add collaborators if they exist
        if (collaborators && Array.isArray(collaborators)) {
          collaborators.forEach((collaborator: any) => {
            // Only add if not already included (not owner or assignee)
            const collaboratorKey = `${collaborator.id}-${collaborator.domain}`;
            const ownerKey = `${task.user_id}-${task.domain}`;
            const assigneeKey = assignee_id
              ? `${assignee_id}-${assignee}`
              : null;

            if (
              collaboratorKey !== ownerKey &&
              collaboratorKey !== assigneeKey
            ) {
              usersToHaveStatus.push({
                user_id: collaborator.id,
                domain: collaborator.domain,
              });
            }
          });
        }

        // Find new users to add to task_status_collaborators
        const statusCollaboratorsToAdd = usersToHaveStatus.filter(
          (user) => !existingStatusSet.has(`${user.user_id}-${user.domain}`)
        );

        // Add new status collaborators
        if (statusCollaboratorsToAdd.length > 0) {
          const statusCollaboratorData = statusCollaboratorsToAdd.map(
            (user) => ({
              task_id: taskId,
              user_id: user.user_id,
              domain: user.domain,
              status: "active",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            })
          );

          await tx.task_Status_Collaborators.createMany({
            data: statusCollaboratorData,
          });
        }

        // Create a set of users who should remain in task_status_collaborators
        const shouldRemainSet = new Set(
          usersToHaveStatus.map((user) => `${user.user_id}-${user.domain}`)
        );

        // Find status collaborators to remove (those not in the current list)
        const statusCollaboratorsToRemove = existingStatusCollaborators.filter(
          (c) => !shouldRemainSet.has(`${c.user_id}-${c.domain}`)
        );

        // Remove status collaborators who are no longer involved
        if (statusCollaboratorsToRemove.length > 0) {
          await tx.task_Status_Collaborators.deleteMany({
            where: {
              task_id: taskId,
              OR: statusCollaboratorsToRemove.map((c) => ({
                user_id: c.user_id,
                domain: c.domain,
              })),
            },
          });
        }
      });

      //

      this.sendResponse(res, { message: "Task updated successfully." });
    } catch (error) {
      this.sendError(res, error);
    }
  };

  public updateStatus = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { columnId, domain, user_id } = req.body;

      if (!id || !columnId) {
        this.sendError(
          res,
          { message: "ID and boardColumnId are required." },
          400
        );
        return;
      }

      const task = await prisma.tasks.findFirst({
        where: {
          id,
          domain: domain,
          user_id: user_id,
        },
      });

      if (!task) {
        this.sendError(res, { message: "Task not found." }, 404);
        return;
      }

      await prisma.tasks.update({
        where: { id, user_id, domain },
        data: { boardColumnId: columnId },
      });

      this.sendResponse(res, { message: "Task status updated successfully." });
    } catch (error) {
      this.sendError(res, error);
    }
  };

  public deleteTask = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { user_id, domain } = req.body;

      if (!id || !user_id || !domain) {
        this.sendError(
          res,
          { message: "ID, user ID, and domain are required." },
          400
        );
        return;
      }

      const task = await prisma.tasks.findFirst({
        where: { id, user_id, domain },
      });

      if (!task) {
        //check task status collaborator
        const taskStatusCollaborator =
          await prisma.task_Status_Collaborators.findFirst({
            where: { task_id: id, user_id: user_id, domain: domain },
          });

        if (taskStatusCollaborator) {
          await prisma.task_Status_Collaborators.deleteMany({
            where: { task_id: id, user_id: user_id, domain: domain },
          });
        }

        //check on assignee_id
        const taskAssign = await prisma.tasks.findFirst({
          where: { id: id, assignee_id: user_id, assignee_domain: domain },
        });

        //update task assign on assignee_id to null and assignee_domain to null
        if (taskAssign) {
          await prisma.tasks.update({
            where: { id: id, assignee_id: user_id, assignee_domain: domain },
            data: { assignee_id: null, assignee_domain: null },
          });

          await prisma.task_Collaborators.deleteMany({
            where: { task_id: id, user_id, domain },
          });

          this.sendResponse(res, { message: "Task assignment removed." });
          return;
        }

        //when task not found so go to look up on task_collaborators
        const collaborator = await prisma.task_Collaborators.findFirst({
          where: { task_id: id, user_id: user_id, domain: domain },
        });

        if (!collaborator) {
          this.sendError(res, { message: "Task not found." }, 404);
          return;
        }

        // If collaborator exists, we can delete the task_collaborators
        await prisma.task_Collaborators.deleteMany({
          where: { task_id: id, user_id, domain },
        });
        this.sendResponse(res, {
          message: "You delete yourself from the task.",
        });
        return;
      }

      //delete collaborators
      await prisma.task_Collaborators.deleteMany({
        where: { task_id: id },
      });

      //delete task status collaborators
      await prisma.task_Status_Collaborators.deleteMany({
        where: { task_id: id },
      });

      await prisma.tasks.delete({
        where: { id, user_id, domain },
      });

      this.sendResponse(res, { message: "Task deleted successfully." });
    } catch (error) {
      this.sendError(res, error);
    }
  };

  //get user that have the same domain
  public getCollaborators = async (req: Request, res: Response) => {
    try {
      const domain = req.query.domain as string;

      if (!domain) {
        this.sendError(res, { message: "Domain is required." }, 400);
        return;
      }

      const users = await prisma.users.findMany({
        where: { domain },
        select: {
          id: true,
          domain: true,
          name: true,
          avatar_url: true,
        },
      });

      this.sendResponse(res, users);
    } catch (error) {
      this.sendError(res, error);
    }
  };

  public updateStatusTask = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { domain, user_id } = req.body;

      if (!id) {
        this.sendError(res, { message: "Task Id is required." }, 400);
        return;
      }

      // Check if task belongs to user (owner)
      const task = await prisma.tasks.findFirst({
        where: { id, domain, user_id },
      });

      // Get collaborator status (works for both owner & collaborator cases)
      const taskStatusCollaborator =
        await prisma.task_Status_Collaborators.findFirst({
          where: { task_id: id, user_id, domain },
        });

      if (!task && !taskStatusCollaborator) {
        this.sendError(
          res,
          { message: "Task or collaborator not found." },
          404
        );
        return;
      }

      if (!taskStatusCollaborator) {
        this.sendError(
          res,
          { message: "Task status collaborator not found." },
          404
        );
        return;
      }

      // Toggle status
      const newStatus =
        taskStatusCollaborator.status === "archived" ? "active" : "archived";

      await prisma.task_Status_Collaborators.updateMany({
        where: { task_id: id, user_id, domain },
        data: { status: newStatus },
      });

      this.sendResponse(res, { message: `Task ${newStatus} successfully.` });
    } catch (error) {
      this.sendError(res, error);
    }
  };
}

export default new TaskController();
