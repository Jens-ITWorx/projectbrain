"use client";

import { Navigate, useParams } from "react-router-dom";

const Decisions = () => {
  const { projectId } = useParams();
  return <Navigate to={projectId ? `/projects/${projectId}/knowledge?view=decisions` : "/projects"} replace />;
};

export default Decisions;
