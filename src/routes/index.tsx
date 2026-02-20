import { createHashRouter } from "react-router-dom";
import { ListChats } from "../modules/ModuleChat/routes/ListChats";
import { DirectMessageOpened } from "../modules/ModuleChat/routes/DirectMessageOpened";
import { ViewProfileInChat } from "../modules/ModuleChat/routes/ViewProfileInChat";
import { EditProfile } from "../modules/ModuleChat/routes/EditProfile";
import { Privacy } from "../modules/ModuleChat/routes/Privacy";
import { Settings } from "../modules/ModuleChat/routes/Settings";
import { Login } from "../modules/ModuleChat/routes/Login";
import { RequireLoggedUser } from "../modules/ModuleChat/routes/RequireLoggedUser";
import { CreateStory } from "../modules/ModuleChat/routes/CreateStory";
import { StoryViewer } from "../modules/ModuleChat/routes/StoryViewer";
import { Workspace } from "../core/workspace/Workspace";

export const appRouter = createHashRouter([
  {
    path: "/login",
    element: <Login />,
  },
  {
    element: <RequireLoggedUser />,
    children: [
      {
        path: "/",
        element: <Workspace />,
      },
      {
        path: "/chat",
        element: <ListChats />,
      },
      {
        path: "/direct-message-opened/:chatId",
        element: <DirectMessageOpened />,
      },
      {
        path: "/view-profile-in-chat/:chatId",
        element: <ViewProfileInChat />,
      },
      {
        path: "/edit-profile",
        element: <EditProfile />,
      },
      {
        path: "/privacy",
        element: <Privacy />,
      },
      {
        path: "/settings",
        element: <Settings />,
      },
      {
        path: "/story/create",
        element: <CreateStory />,
      },
      {
        path: "/story/view/:profileId",
        element: <StoryViewer />,
      },
    ],
  },
]);

